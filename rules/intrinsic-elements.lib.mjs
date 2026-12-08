/**
 * JSX.IntrinsicElements from @types/react: each tag with the attribute type
 * and element interface React types it with. Tags typed with the generic
 * HTMLElement or SVGElement are left out.
 *
 * tests/tooling/intrinsic-elements.test.ts fails when this falls out of sync with the
 * installed @types/react and prints the entries to paste here.
 */
export const REACT_INTRINSIC_ELEMENTS = new Map([
  ['a', ['AnchorHTMLAttributes', 'HTMLAnchorElement']],
  ['area', ['AreaHTMLAttributes', 'HTMLAreaElement']],
  ['audio', ['AudioHTMLAttributes', 'HTMLAudioElement']],
  ['base', ['BaseHTMLAttributes', 'HTMLBaseElement']],
  ['blockquote', ['BlockquoteHTMLAttributes', 'HTMLQuoteElement']],
  ['body', ['HTMLAttributes', 'HTMLBodyElement']],
  ['br', ['HTMLAttributes', 'HTMLBRElement']],
  ['button', ['ButtonHTMLAttributes', 'HTMLButtonElement']],
  ['canvas', ['CanvasHTMLAttributes', 'HTMLCanvasElement']],
  ['col', ['ColHTMLAttributes', 'HTMLTableColElement']],
  ['colgroup', ['ColgroupHTMLAttributes', 'HTMLTableColElement']],
  ['data', ['DataHTMLAttributes', 'HTMLDataElement']],
  ['datalist', ['HTMLAttributes', 'HTMLDataListElement']],
  ['del', ['DelHTMLAttributes', 'HTMLModElement']],
  ['details', ['DetailsHTMLAttributes', 'HTMLDetailsElement']],
  ['dialog', ['DialogHTMLAttributes', 'HTMLDialogElement']],
  ['div', ['HTMLAttributes', 'HTMLDivElement']],
  ['dl', ['HTMLAttributes', 'HTMLDListElement']],
  ['embed', ['EmbedHTMLAttributes', 'HTMLEmbedElement']],
  ['fieldset', ['FieldsetHTMLAttributes', 'HTMLFieldSetElement']],
  ['form', ['FormHTMLAttributes', 'HTMLFormElement']],
  ['h1', ['HTMLAttributes', 'HTMLHeadingElement']],
  ['h2', ['HTMLAttributes', 'HTMLHeadingElement']],
  ['h3', ['HTMLAttributes', 'HTMLHeadingElement']],
  ['h4', ['HTMLAttributes', 'HTMLHeadingElement']],
  ['h5', ['HTMLAttributes', 'HTMLHeadingElement']],
  ['h6', ['HTMLAttributes', 'HTMLHeadingElement']],
  ['head', ['HTMLAttributes', 'HTMLHeadElement']],
  ['hr', ['HTMLAttributes', 'HTMLHRElement']],
  ['html', ['HtmlHTMLAttributes', 'HTMLHtmlElement']],
  ['iframe', ['IframeHTMLAttributes', 'HTMLIFrameElement']],
  ['img', ['ImgHTMLAttributes', 'HTMLImageElement']],
  ['input', ['InputHTMLAttributes', 'HTMLInputElement']],
  ['ins', ['InsHTMLAttributes', 'HTMLModElement']],
  ['label', ['LabelHTMLAttributes', 'HTMLLabelElement']],
  ['legend', ['HTMLAttributes', 'HTMLLegendElement']],
  ['li', ['LiHTMLAttributes', 'HTMLLIElement']],
  ['link', ['LinkHTMLAttributes', 'HTMLLinkElement']],
  ['map', ['MapHTMLAttributes', 'HTMLMapElement']],
  ['meta', ['MetaHTMLAttributes', 'HTMLMetaElement']],
  ['meter', ['MeterHTMLAttributes', 'HTMLMeterElement']],
  ['object', ['ObjectHTMLAttributes', 'HTMLObjectElement']],
  ['ol', ['OlHTMLAttributes', 'HTMLOListElement']],
  ['optgroup', ['OptgroupHTMLAttributes', 'HTMLOptGroupElement']],
  ['option', ['OptionHTMLAttributes', 'HTMLOptionElement']],
  ['output', ['OutputHTMLAttributes', 'HTMLOutputElement']],
  ['p', ['HTMLAttributes', 'HTMLParagraphElement']],
  ['param', ['ParamHTMLAttributes', 'HTMLParamElement']],
  ['pre', ['HTMLAttributes', 'HTMLPreElement']],
  ['progress', ['ProgressHTMLAttributes', 'HTMLProgressElement']],
  ['q', ['QuoteHTMLAttributes', 'HTMLQuoteElement']],
  ['slot', ['SlotHTMLAttributes', 'HTMLSlotElement']],
  ['script', ['ScriptHTMLAttributes', 'HTMLScriptElement']],
  ['select', ['SelectHTMLAttributes', 'HTMLSelectElement']],
  ['source', ['SourceHTMLAttributes', 'HTMLSourceElement']],
  ['span', ['HTMLAttributes', 'HTMLSpanElement']],
  ['style', ['StyleHTMLAttributes', 'HTMLStyleElement']],
  ['table', ['TableHTMLAttributes', 'HTMLTableElement']],
  ['template', ['HTMLAttributes', 'HTMLTemplateElement']],
  ['tbody', ['HTMLAttributes', 'HTMLTableSectionElement']],
  ['td', ['TdHTMLAttributes', 'HTMLTableDataCellElement']],
  ['textarea', ['TextareaHTMLAttributes', 'HTMLTextAreaElement']],
  ['tfoot', ['HTMLAttributes', 'HTMLTableSectionElement']],
  ['th', ['ThHTMLAttributes', 'HTMLTableHeaderCellElement']],
  ['thead', ['HTMLAttributes', 'HTMLTableSectionElement']],
  ['time', ['TimeHTMLAttributes', 'HTMLTimeElement']],
  ['title', ['HTMLAttributes', 'HTMLTitleElement']],
  ['tr', ['HTMLAttributes', 'HTMLTableRowElement']],
  ['track', ['TrackHTMLAttributes', 'HTMLTrackElement']],
  ['ul', ['HTMLAttributes', 'HTMLUListElement']],
  ['video', ['VideoHTMLAttributes', 'HTMLVideoElement']],
  ['webview', ['WebViewHTMLAttributes', 'HTMLWebViewElement']],
  ['svg', ['SVGProps', 'SVGSVGElement']],
  ['circle', ['SVGProps', 'SVGCircleElement']],
  ['clipPath', ['SVGProps', 'SVGClipPathElement']],
  ['defs', ['SVGProps', 'SVGDefsElement']],
  ['desc', ['SVGProps', 'SVGDescElement']],
  ['ellipse', ['SVGProps', 'SVGEllipseElement']],
  ['feBlend', ['SVGProps', 'SVGFEBlendElement']],
  ['feColorMatrix', ['SVGProps', 'SVGFEColorMatrixElement']],
  ['feComponentTransfer', ['SVGProps', 'SVGFEComponentTransferElement']],
  ['feComposite', ['SVGProps', 'SVGFECompositeElement']],
  ['feConvolveMatrix', ['SVGProps', 'SVGFEConvolveMatrixElement']],
  ['feDiffuseLighting', ['SVGProps', 'SVGFEDiffuseLightingElement']],
  ['feDisplacementMap', ['SVGProps', 'SVGFEDisplacementMapElement']],
  ['feDistantLight', ['SVGProps', 'SVGFEDistantLightElement']],
  ['feDropShadow', ['SVGProps', 'SVGFEDropShadowElement']],
  ['feFlood', ['SVGProps', 'SVGFEFloodElement']],
  ['feFuncA', ['SVGProps', 'SVGFEFuncAElement']],
  ['feFuncB', ['SVGProps', 'SVGFEFuncBElement']],
  ['feFuncG', ['SVGProps', 'SVGFEFuncGElement']],
  ['feFuncR', ['SVGProps', 'SVGFEFuncRElement']],
  ['feGaussianBlur', ['SVGProps', 'SVGFEGaussianBlurElement']],
  ['feImage', ['SVGProps', 'SVGFEImageElement']],
  ['feMerge', ['SVGProps', 'SVGFEMergeElement']],
  ['feMergeNode', ['SVGProps', 'SVGFEMergeNodeElement']],
  ['feMorphology', ['SVGProps', 'SVGFEMorphologyElement']],
  ['feOffset', ['SVGProps', 'SVGFEOffsetElement']],
  ['fePointLight', ['SVGProps', 'SVGFEPointLightElement']],
  ['feSpecularLighting', ['SVGProps', 'SVGFESpecularLightingElement']],
  ['feSpotLight', ['SVGProps', 'SVGFESpotLightElement']],
  ['feTile', ['SVGProps', 'SVGFETileElement']],
  ['feTurbulence', ['SVGProps', 'SVGFETurbulenceElement']],
  ['filter', ['SVGProps', 'SVGFilterElement']],
  ['foreignObject', ['SVGProps', 'SVGForeignObjectElement']],
  ['g', ['SVGProps', 'SVGGElement']],
  ['image', ['SVGProps', 'SVGImageElement']],
  ['line', ['SVGLineElementAttributes', 'SVGLineElement']],
  ['linearGradient', ['SVGProps', 'SVGLinearGradientElement']],
  ['marker', ['SVGProps', 'SVGMarkerElement']],
  ['mask', ['SVGProps', 'SVGMaskElement']],
  ['metadata', ['SVGProps', 'SVGMetadataElement']],
  ['path', ['SVGProps', 'SVGPathElement']],
  ['pattern', ['SVGProps', 'SVGPatternElement']],
  ['polygon', ['SVGProps', 'SVGPolygonElement']],
  ['polyline', ['SVGProps', 'SVGPolylineElement']],
  ['radialGradient', ['SVGProps', 'SVGRadialGradientElement']],
  ['rect', ['SVGProps', 'SVGRectElement']],
  ['set', ['SVGProps', 'SVGSetElement']],
  ['stop', ['SVGProps', 'SVGStopElement']],
  ['switch', ['SVGProps', 'SVGSwitchElement']],
  ['symbol', ['SVGProps', 'SVGSymbolElement']],
  ['text', ['SVGTextElementAttributes', 'SVGTextElement']],
  ['textPath', ['SVGProps', 'SVGTextPathElement']],
  ['tspan', ['SVGProps', 'SVGTSpanElement']],
  ['use', ['SVGProps', 'SVGUseElement']],
  ['view', ['SVGProps', 'SVGViewElement']],
]);

// DOM interfaces that React types under other names.
const DOM_TAGS_BY_ELEMENT_TYPE = new Map([
  ['HTMLTableCellElement', ['td', 'th']],
]);

function groupTagsByElementType() {
  const tagsByElementType = new Map();
  for (const [tag, [, elementType]] of REACT_INTRINSIC_ELEMENTS) {
    const tags = tagsByElementType.get(elementType) ?? [];
    tags.push(tag);
    tagsByElementType.set(elementType, tags);
  }
  return tagsByElementType;
}

/** Element interfaces and the tags React types with them. */
export const TAGS_BY_ELEMENT_TYPE = new Map([
  ...groupTagsByElementType(),
  ...DOM_TAGS_BY_ELEMENT_TYPE,
]);

const ATTRIBUTE_TYPES = new Set(
  [...REACT_INTRINSIC_ELEMENTS.values()].map(([attributeType]) => attributeType)
);

/** Whether a React export types the props of one element, like `HTMLAttributes<HTMLDivElement>`. */
export function isElementPropsType(exportName) {
  return ATTRIBUTE_TYPES.has(exportName);
}

/** The attribute type React gives a tag's props, like `InputHTMLAttributes` for `input`. */
export function getAttributeType(tag) {
  return REACT_INTRINSIC_ELEMENTS.get(tag)?.[0] ?? null;
}
