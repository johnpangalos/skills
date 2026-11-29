// Returns one or more nodes as the text of an export file (<exports>/<name>.json): where each one
// sits, and the exact values it is drawn with. Read-only: it changes nothing in Figma. Run it
// with the Figma MCP (`node scripts/print.ts export-node 1:91` prints the code for `use_figma`)
// and save the result exactly as returned.
//
// Components. One id that is a component set gives one entry per variant, keyed by the variant's
// name. Several ids (`export-node 18:13 18:14 18:23`) give entries keyed `<node name>/<variant>`
// for sets and `<node name>` for the rest. A node that lays out two or more children also gets
// `layout` (direction, gap, padding and, with a stroke, whether the stroke is in the layout) and
// an entry per child, keyed `<parent> > <label or name>` with its position inside the parent.
//
// Pages. An id that is a frame (not a component) is a page, or part of one, built from
// instances: every frame under it gets an entry, all the way down, and so does every text node,
// with its type. A group gets no entry of its own: its children are walked as children of the
// entry above it, and Figma reports a group's children's x and y relative to the nearest frame,
// which is that entry, so they hold. Any other container with children is walked the same way
// (a section can't sit inside a frame, so a page has none). An instance of a library component
// gets one entry, its box, and nothing inside it: the component is the design system's to
// measure. An instance of a component made in this file (`local: true`) is opened like a frame,
// since the app builds it. Each entry names its `parent` entry, and its x and y are inside that
// parent. A frame's `label` is null here, because its text has entries of its own.
//
// What a box records: its size and position, `fill`, `stroke` and `strokeWeight` (a number, or
// top, right, bottom, left when the sides differ; 0 with no stroke), `strokeAlign`, and `dotted` or
// `dashed` (with a stroke only: dotted when every dash and gap of its pattern is the stroke's width,
// as CSS draws dots, dashed for any other pattern), `radius` (a number, or top-left, top-right, bottom-right, bottom-left
// when the corners differ), `rings` (spread-only drop shadows: no blur and no offset, a focus
// ring, as colour and spread), `shadows` (every other visible shadow, an inset ring included: x,
// y, blur, spread, colour, inset), `backdropBlur` (the radius of its visible background blur, in
// px: Figma's radius is the length CSS's `backdrop-filter: blur()` takes; 0 with none), `opacity`,
// `sizing` (hug, fill or fixed, across then down), and `minWidth`/`maxWidth`/`minHeight`/`maxHeight`
// where set. A shadow (drop or inner) with no blur, no offset and no spread draws nothing, so it is
// in neither list; a background blur of radius 0 draws nothing too. CSS has one backdrop-filter, so
// a box with two or more visible background blurs throws, naming the node, rather than one being
// picked, and so does a progressive blur with a radius above 0 at either end, whose radius changes
// across the box, which `blur()` can't draw. A layer blur (CSS's `filter: blur()`) isn't a background blur and isn't recorded.
// Colours are "#rrggbb", or "#rrggbbaa" when see-through.
//
// `layout` (two or more laid-out children) adds `justify` and `align` in CSS's words, and `wrap`
// with `rowGap` when it wraps. Each is left out where it can't show. `justify`: when the box
// hugs its direction and has no min size on that axis (no free room), or a child fills it.
// `align`: when every child fills across or already spans the box's content across, which is the
// box less its padding and, when auto layout takes the stroke's room (`strokesIncludedInLayout`),
// less the stroke.
//
// `outline` and `unmeasured` (component entries only, not a page's) describe a box's absolutely
// positioned children: those auto layout doesn't place (layoutPositioning ABSOLUTE), and every
// child of a box with no auto layout. An even, stroke-only frame or rectangle around the box, with
// nothing else on it, is a focus ring, and it becomes the box's `outline`: `{ width, offset, color }`
// as CSS draws an outline, plus `style` ("dotted" or "dashed", by the rule above) when its stroke is dashed (`offset` is the gap from the box's edge to the outline's inner edge, and
// the corners follow the box's). Its colour and weight are named in `tokens` as `outline` and
// `outlineWidth`. Every other such child is named by its layer in `unmeasured`, which the helper
// reports, so nothing is dropped: a second ring, a ring beside the box's own outside stroke (CSS has
// one outline), a ring CSS can't draw exactly (a width or offset that isn't whole pixels, or corners
// that differ), and a text that isn't the label (the label has its own entry). A hidden child is
// ignored, as it is everywhere, and so is a ring whose stroke draws nothing (a weight of 0, or a
// paint at 0% opacity).
//
// `label` (a component's first text) and a page's text entries carry the type: `fontFamily`,
// `fontSize`, `fontWeight`, `lineHeight` (px; a percent is of the font size; null for AUTO),
// `letterSpacing` (px), `textCase`, `textDecoration`, and `textAlign` where the text has a set
// width. `tokens`, where anything is bound to a variable or style, names them: a variable by its
// web code syntax, a style by its name (a background blur's radius is named as `backdropBlur`; an
// effect style, as `effect`). A text style names its own font, so `tokens` leaves out
// fontFamily, fontSize, fontWeight, lineHeight and letterSpacing when the text has one. `tokens`
// records `stroke` and `strokeWeight` only where there is a stroke.
//
// Format 2 (`"format": 2`, after `node`): a field at its default is left out. Those are `fill`,
// `stroke` and `label` null; `strokeWeight` and `radius` 0; `rings` and `shadows` empty;
// `backdropBlur` 0; `opacity` 1; a text's `letterSpacing` 0; `textCase` and `textDecoration` "none"; `strokeAlign` "inside";
// `outline` null and `unmeasured` empty.
// The reader (figma.ts, loadFigmaNodes) fills them back in, so a file without a `format` (written
// before this) has its absent fields skipped instead.
//
// Every entry has the node's `id`. Keys are unique: a repeated key is numbered (`Row`,
// `Row (2)`), since a JSON object keeps only the last of two equal keys and the first would go
// unmeasured.
//
// The last line is a hash of everything above it, which the tests check, so a copy that lost
// or changed a character fails instead of quietly testing against the wrong numbers.
export default async function exportNode(...nodeIds: string[]): Promise<string> {
  // Figma stores numbers as 32-bit floats (0.35 reads back as 0.3499999940…): round what is computed.
  const round = (value: number) => Math.round(value * 100) / 100;
  // "#rrggbb", or "#rrggbbaa" when the colour is see-through (a paint's opacity, a colour's alpha).
  // The alpha byte is printed only when it isn't 255 once rounded, so 0.999 is "#ffffff", not "#ffffffff".
  const hex = ({ r, g, b }: RGB, alpha = 1) => {
    const byte = (c: number) => Math.round(c * 255).toString(16).padStart(2, "0");
    return "#" + [r, g, b].map(byte).join("") + (Math.round(alpha * 255) < 255 ? byte(alpha) : "");
  };
  const firstSolid = (paints: readonly Paint[] | typeof figma.mixed) =>
    Array.isArray(paints) ? paints.find((p): p is SolidPaint => p.type === "SOLID" && p.visible !== false) : undefined;
  const solid = (paints: readonly Paint[] | typeof figma.mixed) => {
    const paint = firstSolid(paints);
    return paint ? hex(paint.color, paint.opacity ?? 1) : null;
  };
  // Figma reports `figma.mixed` (a symbol) when a value differs within the node.
  const single = <T>(value: T | typeof figma.mixed) => (typeof value === "symbol" ? null : (value as T));
  // Line height in pixels, as CSS computes it: Figma's percent is of the font size. Null for AUTO,
  // and for a mixed value.
  const lineHeightPx = (node: TextNode) => {
    const value = single(node.lineHeight);
    const size = single(node.fontSize);
    if (value?.unit === "PIXELS") return value.value;
    if (value?.unit === "PERCENT" && size !== null) return round((value.value / 100) * size);
    return null;
  };
  // Letter spacing in pixels, as CSS computes it: Figma's percent is of the font size.
  const tracking = (node: TextNode) => {
    const value = single(node.letterSpacing);
    const size = single(node.fontSize);
    if (!value) return null;
    if (value.unit === "PIXELS") return round(value.value);
    return size === null ? null : round((value.value / 100) * size);
  };
  // Text properties in the words CSS uses for them, so a test compares them with getComputedStyle.
  // Figma's word → CSS's; null for a value that is mixed, or one with no CSS word.
  const css = (words: Record<string, string>, value: string | typeof figma.mixed) =>
    (typeof value === "string" && words[value]) || null;
  const textCase = (value: TextCase | typeof figma.mixed) =>
    css({ ORIGINAL: "none", UPPER: "uppercase", LOWER: "lowercase", TITLE: "capitalize", SMALL_CAPS: "small-caps", SMALL_CAPS_FORCED: "small-caps" }, value);
  const textDecoration = (value: TextDecoration | typeof figma.mixed) =>
    css({ NONE: "none", UNDERLINE: "underline", STRIKETHROUGH: "line-through" }, value);
  const textAlign = (node: TextNode) =>
    css({ LEFT: "left", CENTER: "center", RIGHT: "right", JUSTIFIED: "justify" }, node.textAlignHorizontal);
  // A text's type, for a component's label and for a text on a page. Alignment only matters, and
  // is only recorded, when the text wraps to a set width: a box that hugs its text has no room to align in.
  const typeOf = (node: TextNode) => ({
    fontFamily: single(node.fontName)?.family ?? null,
    fontSize: single(node.fontSize),
    fontWeight: single(node.fontWeight),
    lineHeight: lineHeightPx(node),
    letterSpacing: tracking(node),
    textCase: textCase(node.textCase),
    textDecoration: textDecoration(node.textDecoration),
    ...(node.textAutoResize !== "WIDTH_AND_HEIGHT" && { textAlign: textAlign(node) }),
  });

  // The names of the variables and styles a node's values come from: a variable by its WEB code
  // syntax (`var(--color-blue-600)`, what the Tailwind utility is read from), or its name where it
  // has none; a style by its name (`text-sm/medium`, `shadow-md`). Only what is bound is listed.
  const variables = new Map<string, string | null>();
  const variableName = async (alias: VariableAlias | readonly VariableAlias[] | undefined): Promise<string | null> => {
    const aliases = ([] as VariableAlias[]).concat((alias ?? []) as VariableAlias | VariableAlias[]);
    // A text's bound values are per run of characters: one name only when every run shares it.
    if (aliases.length === 0 || aliases.some((a) => a.id !== aliases[0]!.id)) return null;
    const id = aliases[0]!.id;
    if (!variables.has(id)) {
      const variable = await figma.variables.getVariableByIdAsync(id);
      variables.set(id, variable ? (variable.codeSyntax.WEB ?? variable.name) : null);
    }
    return variables.get(id)!;
  };
  const styleName = async (id: string | typeof figma.mixed) =>
    typeof id === "string" && id !== "" ? ((await figma.getStyleByIdAsync(id))?.name ?? null) : null;
  const paintToken = async (node: SceneNode & MinimalFillsMixin, field: "fills" | "strokes") => {
    const style = await styleName(field === "fills" ? node.fillStyleId : (node as MinimalStrokesMixin).strokeStyleId);
    return style ?? variableName(firstSolid((node as never)[field])?.boundVariables?.color);
  };
  // One name for four sides or corners that share it, four (or null for one that has none) otherwise.
  const fourNames = async (bound: Record<string, unknown>, fields: string[]) => {
    const names = await Promise.all(fields.map((field) => variableName(bound[field] as VariableAlias | undefined)));
    if (names.every((name) => name === null)) return null;
    return names.every((name) => name === names[0]) ? names[0] : names;
  };
  async function tokensOf(node: Box | TextNode, label?: TextNode) {
    const bound = (node.boundVariables ?? {}) as Record<string, VariableAlias | VariableAlias[] | undefined>;
    const tokens: Record<string, unknown> = {};
    const set = (key: string, value: unknown) => {
      if (value !== null && value !== undefined) tokens[key] = value;
    };
    if (node.type !== "TEXT") {
      set("fill", await paintToken(node, "fills"));
      // A stroke's binding is named only where there is a stroke to bind it to.
      if (solid(node.strokes) !== null) {
        set("stroke", await paintToken(node, "strokes"));
        set("strokeWeight", await fourNames(bound, ["strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"]));
      }
      set("radius", await fourNames(bound, ["topLeftRadius", "topRightRadius", "bottomRightRadius", "bottomLeftRadius"]));
      set("gap", await variableName(bound.itemSpacing));
      set("rowGap", await variableName(bound.counterAxisSpacing));
      set("padding", await fourNames(bound, ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]));
      for (const field of ["width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight"]) {
        set(field, await variableName(bound[field]));
      }
      set("effect", await styleName(node.effectStyleId));
      set("backdropBlur", await variableName(backgroundBlur(node)?.boundVariables?.radius));
    }
    set("opacity", await variableName(bound.opacity));
    const text = node.type === "TEXT" ? node : label;
    if (text) {
      const textBound = (text.boundVariables ?? {}) as Record<string, VariableAlias | VariableAlias[] | undefined>;
      const style = await styleName(text.textStyleId);
      set("text", style);
      set("textColor", await paintToken(text, "fills"));
      // A text style names its own font, so its bindings aren't repeated (the style is checked instead).
      if (style === null) {
        for (const field of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing"]) {
          set(field, await variableName(textBound[field]));
        }
      }
    }
    return Object.keys(tokens).length > 0 ? { tokens } : {};
  }

  type Box = FrameNode | ComponentNode | InstanceNode;
  // A box's background blur: its visible BACKGROUND_BLUR effect that blurs (a radius above 0 once
  // rounded; for a progressive blur, its start or end radius), or undefined. CSS draws one
  // backdrop-filter, so a box with two throws, naming the node, rather than one being picked. So does
  // a progressive blur (its radius changes across the box, and `radius` is only its end), which
  // `blur()` can't draw. A LAYER_BLUR is CSS's `filter`, not this, and isn't counted.
  const progressive = (effect: BlurEffect) => "blurType" in effect && effect.blurType === "PROGRESSIVE";
  const blurs = (effect: BlurEffect) =>
    round(effect.radius) > 0 || (progressive(effect) && round((effect as BlurEffectProgressive).startRadius ?? 0) > 0);
  const backgroundBlur = (node: Box) => {
    const drawn = node.effects.filter(
      (effect): effect is BlurEffect => effect.type === "BACKGROUND_BLUR" && effect.visible !== false && blurs(effect),
    );
    if (drawn.length > 1) {
      throw new Error(`${node.name} (${node.id}) has ${drawn.length} visible background blurs, and CSS draws one backdrop-filter: keep one in Figma`);
    }
    if (drawn[0] && progressive(drawn[0])) {
      throw new Error(`${node.name} (${node.id}) has a progressive background blur, which CSS's blur() can't draw: make it uniform in Figma`);
    }
    return drawn[0];
  };
  const isBox = (node: BaseNode): node is Box =>
    node.type === "FRAME" || node.type === "COMPONENT" || node.type === "INSTANCE";
  // The children auto layout places: not hidden, not absolutely positioned.
  const flow = (node: Box) =>
    node.layoutMode === "NONE"
      ? []
      : node.children.filter((child) => child.visible && !("layoutPositioning" in child && child.layoutPositioning === "ABSOLUTE"));
  const firstText = (node: Box) => node.children.find((child): child is TextNode => child.type === "TEXT" && child.visible);
  // A long text makes a long key; its first 40 characters are enough to find it.
  const short = (text: string) => (text.length > 40 ? text.slice(0, 39) + "…" : text);
  // What a box on a page is called in a key. A frame: its layer name ("Header"). An instance: its
  // text property named label or title ("Date of injury" for a TextField, whose first text child
  // is its description), else its own text ("Save draft"), else its first text property, else
  // its name. Properties come in no set order, so the named ones go first.
  const labelOf = (node: Box) => {
    if (node.type !== "INSTANCE") return node.name;
    const texts = Object.entries(node.componentProperties).filter(([, p]) => p.type === "TEXT");
    const named = texts.find(([name]) => /^(label|title)$/i.test(name.split("#")[0]!));
    const text = named?.[1].value ?? firstText(node)?.characters ?? texts[0]?.[1].value;
    return typeof text === "string" ? short(text) : node.name;
  };

  // Where auto layout puts the children, in CSS's words: justify-content along the direction,
  // align-items across it. Left out where it can't show: justify when the box hugs its direction
  // with no min size on that axis (no free room), or a child fills it (the child takes the room);
  // align when every child fills across or already spans the box's content across (within 1px,
  // as the fill check is).
  const sizingAlong = (child: SceneNode, horizontal: boolean) =>
    "layoutSizingHorizontal" in child ? (horizontal ? child.layoutSizingHorizontal : child.layoutSizingVertical) : "FIXED";
  function alignment(node: Box, laidOut: SceneNode[]) {
    const horizontal = node.layoutMode === "HORIZONTAL";
    const stroked = solid(node.strokes) !== null;
    const justify = css({ MIN: "start", CENTER: "center", MAX: "end", SPACE_BETWEEN: "space-between" }, node.primaryAxisAlignItems);
    const align = css({ MIN: "start", CENTER: "center", MAX: "end", BASELINE: "baseline" }, node.counterAxisAlignItems);
    // The box's content across the children: less its padding, and less the stroke when auto
    // layout takes the stroke's room. Stroke weights are only taken off where there is a stroke.
    const strokeRoom = stroked && node.strokesIncludedInLayout
      ? horizontal ? node.strokeTopWeight + node.strokeBottomWeight : node.strokeLeftWeight + node.strokeRightWeight
      : 0;
    const across = horizontal
      ? node.height - node.paddingTop - node.paddingBottom - strokeRoom
      : node.width - node.paddingLeft - node.paddingRight - strokeRoom;
    const spans = (child: SceneNode) =>
      "width" in child && Math.abs((horizontal ? child.height : child.width) - across) <= 1;
    const hugs = (horizontal ? node.layoutSizingHorizontal : node.layoutSizingVertical) === "HUG";
    // A min size on the axis leaves room a hugging box can justify into.
    const minAlong = horizontal ? node.minWidth : node.minHeight;
    const roomless = hugs && (minAlong === null || minAlong === undefined);
    return {
      ...(!roomless && !laidOut.some((child) => sizingAlong(child, horizontal) === "FILL") && { justify }),
      ...(!laidOut.every((child) => sizingAlong(child, !horizontal) === "FILL" || spans(child)) && { align }),
    };
  }

  // Format 2: a field at its default is left out, and the reader puts it back. `rings` and
  // `shadows` default to an empty list; the rest to the value here.
  const defaults: Record<string, unknown> = {
    fill: null, stroke: null, strokeWeight: 0, radius: 0, rings: [], label: null, opacity: 1, shadows: [], backdropBlur: 0,
    letterSpacing: 0, textCase: "none", textDecoration: "none", strokeAlign: "inside",
  };
  const isDefault = (key: string, value: unknown) =>
    key in defaults && (Array.isArray(defaults[key]) ? Array.isArray(value) && value.length === 0 : value === defaults[key]);
  const withoutDefaults = <T extends object>(fields: T): Partial<T> =>
    Object.fromEntries(Object.entries(fields).filter(([key, value]) => !isDefault(key, value))) as Partial<T>;

  // How a stroke is drawn: null when solid, "dotted" when every dash and gap of its pattern is as
  // long as the stroke is wide (with per-side weights, the widest side's), which is what CSS's
  // `dotted` draws, and "dashed" for any other pattern.
  const dashOf = (node: Box | FrameNode | RectangleNode): "dotted" | "dashed" | null => {
    if (node.dashPattern.length === 0) return null;
    const weight =
      single(node.strokeWeight) ?? Math.max(node.strokeTopWeight, node.strokeRightWeight, node.strokeBottomWeight, node.strokeLeftWeight);
    return weight > 0 && node.dashPattern.every((length) => Math.abs(length - weight) < 0.01) ? "dotted" : "dashed";
  };

  async function describe(node: Box, withLabel: boolean) {
    const label = withLabel ? firstText(node) : undefined;
    const laidOut = flow(node);
    const stroke = solid(node.strokes);
    const weight = single(node.strokeWeight);
    const radius = single(node.cornerRadius);
    // A shadow, drop or inner, with no blur, no offset and no spread draws nothing: it is in neither list.
    const isEmpty = (effect: DropShadowEffect | InnerShadowEffect) =>
      effect.radius === 0 && effect.offset.x === 0 && effect.offset.y === 0 && (effect.spread ?? 0) === 0;
    const shadows = node.effects.filter(
      (effect): effect is DropShadowEffect | InnerShadowEffect =>
        (effect.type === "DROP_SHADOW" || effect.type === "INNER_SHADOW") && effect.visible !== false && !isEmpty(effect),
    );
    // A ring: a drop shadow that only spreads, with no blur and no offset.
    const isRing = (effect: DropShadowEffect | InnerShadowEffect) =>
      effect.type === "DROP_SHADOW" && effect.radius === 0 && effect.offset.x === 0 && effect.offset.y === 0;
    return withoutDefaults({
      id: node.id,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      fill: solid(node.fills),
      stroke,
      // One weight, or top, right, bottom, left when the sides differ; 0 with no stroke.
      strokeWeight: stroke ? (weight ?? [node.strokeTopWeight, node.strokeRightWeight, node.strokeBottomWeight, node.strokeLeftWeight]) : 0,
      // One radius, or top-left, top-right, bottom-right, bottom-left when the corners differ.
      radius: radius ?? [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius],
      // Spread-only shadows are how Figma draws a focus ring: [colour, spread], outermost first.
      rings: shadows.flatMap((effect) => (isRing(effect) ? [[hex(effect.color, effect.color.a), effect.spread ?? 0]] : [])),
      label: label
        ? withoutDefaults({
            x: label.x,
            y: label.y,
            height: label.height,
            color: solid(label.fills),
            ...typeOf(label),
          })
        : null,
      ...(laidOut.length >= 2 && {
        layout: {
          direction: node.layoutMode === "VERTICAL" ? "column" : "row",
          gap: node.itemSpacing,
          padding: [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft],
          // Where a stroke sits relative to the padding. Off (Figma's default), the stroke is drawn
          // over the padding, which is measured from the node's edge. On, the stroke takes room of
          // its own and the padding starts inside it, as padding does inside a CSS border. Only
          // recorded for a node with a stroke, where it changes where the children start.
          ...(stroke !== null && { strokesIncludedInLayout: node.strokesIncludedInLayout }),
          ...alignment(node, laidOut),
          // Children that wrap onto more lines, with the gap between the lines.
          ...(node.layoutWrap === "WRAP" && { wrap: true, rowGap: node.counterAxisSpacing ?? 0 }),
        },
      }),
      opacity: round(node.opacity),
      // Inside (a CSS border), outside (an outline) or centred (half each, which CSS can't draw).
      ...(stroke !== null && { strokeAlign: node.strokeAlign.toLowerCase() }),
      // A dash: dotted when every dash and gap is the stroke's width (CSS's dots), dashed otherwise.
      ...(stroke !== null && dashOf(node) === "dashed" && { dashed: true }),
      ...(stroke !== null && dashOf(node) === "dotted" && { dotted: true }),
      // Every other shadow, in the order CSS lists them: a blur, an offset, or an inset ring.
      shadows: shadows
        .filter((effect) => !isRing(effect))
        .map((effect) => ({
          x: effect.offset.x,
          y: effect.offset.y,
          blur: effect.radius,
          spread: effect.spread ?? 0,
          color: hex(effect.color, effect.color.a),
          inset: effect.type === "INNER_SHADOW",
        })),
      // The background blur's radius, the length CSS's `backdrop-filter: blur()` takes; 0 with none.
      backdropBlur: round(backgroundBlur(node)?.radius ?? 0),
      // How auto layout sizes it, across and down: hug its content, fill its parent, or fixed.
      sizing: [node.layoutSizingHorizontal, node.layoutSizingVertical].map((sizing) => sizing.toLowerCase()),
      ...Object.fromEntries(
        (["minWidth", "maxWidth", "minHeight", "maxHeight"] as const).flatMap((field) =>
          node[field] === null || node[field] === undefined ? [] : [[field, node[field]]],
        ),
      ),
      ...(await tokensOf(node, label)),
    });
  }

  // A ring is a frame or a rectangle: the only kinds of child a focus ring is drawn as.
  const isRingShape = (child: SceneNode): child is FrameNode | RectangleNode =>
    child.type === "FRAME" || child.type === "RECTANGLE";
  const visible = (items: readonly { visible?: boolean }[]) => items.filter((item) => item.visible !== false);
  // A ring whose stroke draws nothing (a weight of 0, or a solid paint at 0% opacity), with no fill,
  // effect or child of its own, draws nothing at all: it is left out, as a hidden child is.
  const drawsNothing = (child: SceneNode) => {
    if (!isRingShape(child) || !Array.isArray(child.strokes)) return false;
    const paint = firstSolid(child.strokes);
    const strokeDraws = paint !== undefined && (paint.opacity ?? 1) > 0 && single(child.strokeWeight) !== 0;
    const filled = Array.isArray(child.fills) && visible(child.fills).length > 0;
    const effected = visible(child.effects).length > 0;
    const parted = "children" in child && child.children.some((grandchild) => grandchild.visible);
    return paint !== undefined && !strokeDraws && !filled && !effected && !parted;
  };
  // A box's corner radii as CSS draws them: where two adjacent radii are longer than the side between
  // them, all four are scaled by one factor (CSS's corner overlap rule), so a radius past half a side
  // comes out as half of it.
  const cornersOf = (node: RectangleCornerMixin & { width: number; height: number }) => {
    const radii = [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius];
    const [tl, tr, br, bl] = radii as [number, number, number, number];
    const ratio = (side: number, sum: number) => (sum > 0 ? side / sum : Infinity);
    const scale = Math.min(1, ratio(node.width, tl + tr), ratio(node.width, bl + br), ratio(node.height, tl + bl), ratio(node.height, tr + br));
    return radii.map((radius) => radius * scale);
  };
  // The outline CSS would draw for a ring around its box, or null where the child isn't one. A ring
  // is unrotated, has no fill, one visible solid stroke of one weight (solid, dotted or dashed), no visible effect,
  // no visible child and full opacity, and sits evenly round the box: its top-left is (-d, -d) and
  // it is the box's size plus 2d. Its corners must be the box's grown by d (a square box's ring is
  // square), since the outline's corners follow the box's. `offset` is the gap from the box's edge to
  // the outline's inner edge, which depends on where Figma puts the stroke.
  const ringOutline = (box: Box, child: FrameNode | RectangleNode) => {
    if (child.rotation !== 0 || round(child.opacity) !== 1) return null;
    if (!Array.isArray(child.fills) || visible(child.fills).length > 0) return null;
    if (!Array.isArray(child.strokes) || visible(child.strokes).length !== 1) return null;
    const color = solid(child.strokes);
    const weight = single(child.strokeWeight);
    if (color === null || weight === null) return null;
    if (visible(child.effects).length > 0) return null;
    if ("children" in child && child.children.some((grandchild) => grandchild.visible)) return null;
    const inset = -child.x;
    if (
      Math.abs(child.y - child.x) > 0.01 ||
      Math.abs(child.width - (box.width + 2 * inset)) > 0.01 ||
      Math.abs(child.height - (box.height + 2 * inset)) > 0.01
    ) {
      return null;
    }
    const expected = cornersOf(box).map((radius) => (radius === 0 ? 0 : Math.max(radius + inset, 0)));
    if (cornersOf(child).some((radius, i) => Math.abs(radius - expected[i]!) > 0.01)) return null;
    const gap = child.strokeAlign === "OUTSIDE" ? inset : child.strokeAlign === "INSIDE" ? inset - weight : inset - weight / 2;
    // Chromium snaps an outline's width and offset to whole pixels, so a ring that isn't whole can't be matched.
    if (!Number.isInteger(round(weight)) || !Number.isInteger(round(gap))) return null;
    // A dotted or dashed ring is an outline of that style; a solid one leaves `style` out.
    const style = dashOf(child);
    return { width: round(weight), offset: round(gap), color, ...(style !== null && { style }) };
  };
  // A component's entry: its box, and its outline and unmeasured children. The absolutely positioned
  // children are those auto layout doesn't place, and every child of a box with no auto layout. A box
  // has one outline: a ring, when it is the only one and the box has no outside stroke of its own.
  // Every other such child (a second ring included) is named in `unmeasured`, by layer, except the
  // label, which has its own entry.
  async function entryOf(node: Box) {
    const described: Record<string, unknown> = await describe(node, true);
    const placed = node.children.filter(
      (child) =>
        child.visible &&
        (node.layoutMode === "NONE" || ("layoutPositioning" in child && child.layoutPositioning === "ABSOLUTE")) &&
        !drawsNothing(child),
    );
    const rings = placed.filter(isRingShape).flatMap((child) => {
      const outline = ringOutline(node, child);
      return outline ? [{ child, outline }] : [];
    });
    const ownOutline = solid(node.strokes) !== null && node.strokeAlign === "OUTSIDE";
    const ring = rings.length === 1 && !ownOutline ? rings[0] : undefined;
    const label = firstText(node);
    const unmeasured = placed.filter((child) => child !== ring?.child && child !== label).map((child) => child.name);
    const outlineTokens: Record<string, unknown> = {};
    if (ring) {
      const colour = await paintToken(ring.child, "strokes");
      const weight = await fourNames((ring.child.boundVariables ?? {}) as Record<string, VariableAlias | undefined>, [
        "strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight",
      ]);
      if (colour !== null) outlineTokens.outline = colour;
      if (weight !== null) outlineTokens.outlineWidth = weight;
    }
    return {
      ...described,
      ...(ring && { outline: ring.outline }),
      ...(unmeasured.length > 0 && { unmeasured }),
      ...(Object.keys(outlineTokens).length > 0 && { tokens: { ...(described.tokens as object | undefined), ...outlineTokens } }),
    };
  }

  // A text node on a page: where it sits, its size, and its type. `wraps` is true when its width
  // is set (the text wraps to it) rather than hugging the text.
  const describeText = async (node: TextNode) =>
    withoutDefaults({
      id: node.id,
      type: "TEXT",
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      color: solid(node.fills),
      ...typeOf(node),
      wraps: node.textAutoResize !== "WIDTH_AND_HEIGHT",
      opacity: round(node.opacity),
      ...(await tokensOf(node)),
    });

  const entries: [string, object][] = [];
  const keys = new Set<string>();
  const unique = (key: string) => {
    let candidate = key;
    for (let n = 2; keys.has(candidate); n++) candidate = `${key} (${n})`;
    keys.add(candidate);
    return candidate;
  };

  // Components: the node, and its laid-out children one level down.
  async function add(key: string, node: Box, isRoot = false) {
    const own = unique(key);
    const entry = await entryOf(node);
    entries.push([own, isRoot ? { ...entry, x: 0, y: 0 } : entry]);
    const laidOut = flow(node);
    if (laidOut.length < 2) return;
    for (const child of laidOut) {
      if (!isBox(child)) continue;
      entries.push([unique(`${own} > ${firstText(child)?.characters ?? child.name}`), await entryOf(child)]);
    }
  }

  // Pages: every frame and text node under the root, stopping at instances, and walking through
  // groups and other containers without an entry for them.
  async function walk(parent: string, node: { children: readonly SceneNode[] }) {
    for (const child of node.children) {
      if (!child.visible) continue;
      if (child.type === "TEXT") {
        entries.push([unique(`${parent} > ${short(child.characters)}`), { ...(await describeText(child)), parent }]);
      } else if (isBox(child)) {
        const key = unique(`${parent} > ${labelOf(child)}`);
        if (child.type === "INSTANCE") {
          const main = await child.getMainComponentAsync();
          const component = main?.parent?.type === "COMPONENT_SET" ? main.parent.name : (main?.name ?? null);
          const variant = main?.parent?.type === "COMPONENT_SET" ? main.name : null;
          // A component from a library is the library's to measure. One made in this file (a
          // ClaimRow) has no code until the app builds it, so its insides are measured here.
          const local = main !== null && !main.remote;
          entries.push([key, { ...(await describe(child, !local)), type: "INSTANCE", component, variant, local, parent }]);
          if (local) await walk(key, child);
        } else {
          entries.push([key, { ...(await describe(child, false)), type: "FRAME", parent }]);
          await walk(key, child);
        }
      } else if ("children" in child) {
        await walk(parent, child);
      }
    }
  }

  for (const nodeId of nodeIds) {
    const node = await figma.getNodeByIdAsync(nodeId);
    const prefix = nodeIds.length > 1 && node ? `${node.name}/` : "";
    if (node?.type === "COMPONENT_SET") {
      for (const variant of node.children) if (isBox(variant)) await add(prefix + variant.name, variant);
    } else if (node?.type === "FRAME") {
      const key = unique(node.name);
      entries.push([key, { ...(await describe(node, false)), x: 0, y: 0, type: "FRAME", parent: null }]);
      await walk(key, node);
    } else if (node && isBox(node)) {
      await add(node.name, node, true);
    } else {
      throw new Error(`${nodeId} is not a component set, component, instance or frame`);
    }
  }

  const lines = entries.map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  const body = `{\n  "file": ${JSON.stringify(figma.fileKey ?? null)},\n  "node": ${JSON.stringify(nodeIds.join(" "))},\n  "format": 2,\n  "variants": {\n${lines.join(",\n")}\n  },\n`;

  // djb2 over the text above; the measuring helper (figma.ts, loadFigmaNodes) computes the same.
  let hash = 5381;
  for (let i = 0; i < body.length; i++) hash = ((hash * 33) ^ body.charCodeAt(i)) >>> 0;
  return `${body}  "hash": "${hash.toString(16)}"\n}\n`;
}
