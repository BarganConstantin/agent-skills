# Figma Plugin API: recipes and traps

These notes come from building a full design system through `use_figma`. Read them before the first
script.

## How the tool behaves

- **One script runs as one transaction.** If it throws, nothing it did is kept. Write scripts so that
  you can run them again without harm: check whether a node already exists before you create it.
- **A failed transport ("transport dropped") means nothing was committed.** Read the state back,
  then run the script again.
- **Keep return values small.** A return value over about 48 KB fails. Return IDs and short strings.
  Never walk the whole document tree and return it.
- **Switch to one page per call** with `await figma.setCurrentPageAsync(page)` before you read or
  change nodes on it.
- **Fonts:** load every font before you set characters or a text property.
- **Text styles:** use `setTextStyleIdAsync`. The sync setter fails.
- **Components:** `figma.getLocalComponentsAsync` does not exist. Use
  `page.findAllWithCriteria({ types: ['COMPONENT'] })` or `['COMPONENT_SET']`.
- **The `figma-use` skill may arrive only as an MCP resource.** Some hosts have no tool that reads MCP
  resources. Then use a local copy of the skill, such as one in another agent's plugin cache, and say
  in the record which copy you read.

## Preamble

```js
await Promise.all([['Inter','Regular'],['Inter','Medium'],['Inter','Semi Bold'],
  ['JetBrains Mono','Regular'],['JetBrains Mono','Medium']]
  .map(([family, style]) => figma.loadFontAsync({ family, style })));
const VARS = await figma.variables.getLocalVariablesAsync();
const V = {}, VI = {}; for (const v of VARS) { V[v.name] = v; VI[v.id] = v; }
const UI = (await figma.variables.getLocalVariableCollectionsAsync()).find(c => c.name === '<UI collection>');
const LM = UI.modes.find(m => m.name === 'Light').modeId;
const DM = UI.modes.find(m => m.name === 'Dark').modeId;
// Resolve an alias chain to a raw colour, for the paint's fallback value.
const rl = v => { let val = v.valuesByMode[LM] ?? Object.values(v.valuesByMode)[0]; let g = 0;
  while (val && val.type === 'VARIABLE_ALIAS' && g++ < 8) { const t = VI[val.id];
    val = t.valuesByMode[LM] ?? Object.values(t.valuesByMode)[0]; } return val; };
// A solid paint bound to a variable: it follows the frame's mode.
const paint = name => { const v = V[name]; const c = rl(v);
  return figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: c.r, g: c.g, b: c.b } }, 'color', v); };
const S = {}; for (const s of await figma.getLocalTextStylesAsync()) S[s.name] = s;
```

Bind padding and radius to dimension variables as well, with `node.setBoundVariable('paddingLeft',
V['space/4'])` and `'topLeftRadius'` and so on.

## Recipes

**Dark copy of a frame.** Make the copy and set the mode. Every bound paint follows it:

```js
const D = L.clone(); page.appendChild(D);
D.name = L.name.replace(/Light$/, 'Dark');
D.setExplicitVariableModeForCollection(UI, DM);
D.x = L.x + 1560; D.y = L.y;
```

**Replace text without losing mixed styling.** For text that has more than one font or style:

```js
for (const fn of t.getRangeAllFontNames(0, t.characters.length)) await figma.loadFontAsync(fn);
const i = t.characters.indexOf(a);
t.insertCharacters(i + a.length, b, 'BEFORE'); t.deleteCharacters(i, i + a.length);
```

To set one span in mono, use `await t.setRangeTextStyleIdAsync(start, end, S['Code/Small'].id)`.

**Dialog over a screen.**

1. Clone a full-frame scrim into the screen. Set it to `layoutPositioning = 'ABSOLUTE'` at 0,0.
2. Add the dialog instance, also ABSOLUTE.
3. Centre it over the content area, not over the whole frame. With a sidebar of width `s`, set
   `x = (W - w) / 2 + s / 2` and `y = (H - h) / 2 - 40`.

For a scrim, use a plain paint with opacity. A paint bound to a variable plus `opacity` rendered
opaque. When the file has a scrim token whose colour carries its own alpha (such as `overlay/scrim`),
draw a new rectangle bound to it, with no layer opacity, instead of cloning one.

Never clone a node by an ID you remember without reading its `name`, `type` and size first. An ID
noted as "the scrim" once turned out to be a whole screen.

**Annotations linked to frames.** Make an instance of the annotation component and fill its text
property. Then link it to its frame, so that an arrange script can move it with the frame:

```js
a.setSharedPluginData('<namespace>', 'for', frame.id);
```

**Screens grid.** Put row `n` at `y = (n - 1) * 1300`. Put state `k` at `x = k * 3120`, with Dark
at `+1560`. Sort state codes as strings: `'' < 'b' < 'c' < 'c2' < 'd' < 'd2'`. When a frame moves,
move its annotations by the same amount. Place annotations in a row under the frame, at
`y + height + 32`, 456 apart.

**Prototype.** Wire the flows on the Light frames only. A NAVIGATE action looks like this:

```js
{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'NODE', destinationId: dest, navigation: 'NAVIGATE',
  transition: { type: 'SMART_ANIMATE', easing: { type: 'EASE_OUT' }, duration: 0.24 },
  resetVideoPosition: false, resetScrollPosition: true }] }
```

Keep the node's other reactions when you add one, and set them with `await node.setReactionsAsync([...])`.
A Dark copy made after the wiring carries links into the Light frames. Remove only its `ON_CLICK`
reactions whose destination is a screen. Never clear all reactions: see the trap below.

**Screenshots.**

1. `get_screenshot` returns a short-lived URL. Download it with `curl -fsSL -o file.png "<url>"`.
   Python's urllib failed on these URLs.
2. To compare many frames, tile them into one image with Pillow, for example two columns with an
   8 px gap. Then read that image.
3. Remove the downloads when you are done, because the URLs are private.

## Traps

| Symptom | Cause | Fix |
|---|---|---|
| An icon turns black after a swap or a variant change. | An instance swap or a variant switch drops the colour overrides on nested strokes. | Recolour the icon's vectors after every swap. |
| A nested button keeps its old state after a variant switch. | Overrides from the old variant can survive. | Set the nested instance's own property explicitly. |
| A text collapses to 1 px high. | FILL height in a horizontal row, and the parent became vertical. | Set `layoutSizingVertical = 'HUG'`. |
| `TypeError` from `findAll`. | Called on a TEXT node. | Check `'findAll' in node` first. |
| "Cannot unwrap symbol". | Setting characters on mixed-font text. | Load `getRangeAllFontNames`, then insert and delete ranges. |
| "Unloaded font" on `textAutoResize`. | The node's font was not loaded. | Load all fonts first. |
| A header cell stays FILL after an insert. | The sizing was set before the node had a parent. | Set the sizing and resize after `appendChild` or `insertChild`. |
| A node does not keep a custom property. | `node.__x = …` throws. | Keep state in variables, or in shared plugin data. |
| `variantOptions` is undefined. | A guessed property name. | Read `componentPropertyDefinitions` first; names are exact, such as `Type` or `Label#30:0`. |
| "24 h" breaks across two lines on a narrow card. | A normal space. | Use a non-breaking space (` `). |
| Empty top-level frames pile up at 0,0. | Leftovers from failed clones. | Remove empty, unnamed-purpose frames at the origin during the arrange pass. |
| A hidden layer inside an instance is missing from `children`, `findOne` and `findAll`. | `figma.skipInvisibleInstanceChildren` is on. | Put `figma.skipInvisibleInstanceChildren = false;` at the top of any script that unhides, counts or sweeps layers. |
| Reading `.characters` throws "node does not exist" on a text that `findAll` returned. | A stale node inside an instance. | Read it through a guard: `try { return t.characters; } catch (e) { return null; }`. |
| A NAVIGATE reaction is rejected. | Its destination is the frame that the node sits in. | Skip the link when the node's top-level frame is the destination. |
| `setCurrentPageAsync` throws. | It was given a frame. | Walk up `parent` until `type === 'PAGE'`. |
| A search for `State=…` finds no instance on a screen. | An instance of a variant is named after its set ("KPI tile"), not after the variant. | Match the set's name, then read `componentProperties`. |
| Clearing a copy's reactions also removed every hover and press state. | An instance's `reactions` include the component's own interactions. | Remove only screen links. To restore, copy the reactions from `mainComponent`, or from the source node (the last part of an `I…;…` ID). |
| A colour sweep reports hundreds of hard-coded colours. | The brand kit's logo and mascot keep their own colours. | Exclude instances of the brand components, and say so in the record. |
| A script throws on `paddingLeft` and nothing it did is kept. | Padding was set on a TEXT node. | Set padding on the frame around the text. Check `node.type` before you set layout properties. |
| A `SPACE_BETWEEN` row breaks apart after an insert. | The new child became one more item spaced across the row. | Wrap the new child and its neighbour in an auto-layout frame first, then insert that frame. |
| `findOne` by a common name ("Actions", "Title") returns the wrong node. | The search reaches into nested instances, such as a hidden frame in the top bar. | Walk the known path from the frame, or search inside the one instance you mean. |
| A translated text is clipped or wraps out of its box. | The component has a fixed height, and the translation is longer (Romanian runs about a third longer than English). | Make the component hug its content and set long texts to grow in height. Check every translated copy by screenshot. |
| A text-style sweep flags a text with `figma.mixed`. | Two styles in one text, such as body and mono. | Check `getStyledTextSegments(['textStyleId'])`: each segment must have a style. |
| An exported PNG is smaller than the frame at its scale. | `download_assets` scales every render down so its longer edge is 4096 px, and says nothing. | Check the size of each file. For a full-size export, use the sheet trick in the next row. |
| An export of many frames takes hundreds of render calls. | One render call for each frame. | `get_screenshot` with `maxDimension` renders a large node at full 1x size (tested up to 5832 × 4613, and tall pages up to 1760 × 12143). Copy about 20 frames into one temporary sheet frame, render the sheet once, and cut it apart locally at the known offsets. Then delete the sheet. One export fell from 191 calls to 11. |
| A script cannot find the control inside a form field, or finds it under a new name. | The control is the field's direct instance child, and swapping it (Input to Select) renames it to the new component. | Take the field's first INSTANCE child, not a child by name. |
| A field's typed value or placeholder disappears after its state changes. | Changing the field's `State` resets the overrides of its nested Input. | Set the state first, then set the nested Input's texts again. An error note also needs the field's "Show help" boolean on. |
| A cloned card is stuck at its old height in its new parent. | The clone keeps its FILL height from the old layout. | Set `layoutSizingVertical = 'HUG'` after `appendChild`. |
| A text resized inside an instance still pushes its neighbours. | Resizing a text node inside an instance does not change the layout width it takes. | Change the parent's gap or padding instead. |
| A focus-ring effect style shows nothing. | A drop-shadow ring does not render on a node with no fill. | Draw the ring as a stroke on a wrapper frame padded by the ring's offset. |
| `getPluginData` or `setPluginData` throws. | Private plugin data is not available in this runtime. | Use `setSharedPluginData(namespace, key, value)` and `getSharedPluginData`. |
| Rows shifted down overlap, or the shift runs away. | The loop compares against a node that it has already moved, such as the row's label. | Read and freeze the threshold y before the loop, then move every node below it once. |
| A text map built by layer name misses strings. | `createText` names a layer after its first characters, so names drift when the copy changes. | Map texts by position (sorted by y, then x) inside a known parent, never by name. |
| A copy of `figma-use` says that only `$fig` can create nodes. | The text of one skill version (v20). | `figma.createFrame` and the rest of the raw Plugin API work in `use_figma`. Try the raw call before you build a workaround. |
