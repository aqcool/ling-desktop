/** Tailwind utilities for PdfBody. */
const styles = {
  body: `ling-pdf-body-body flex flex-col gap-3 box-border w-full min-h-full min-w-full p-3 overflow-visible
    [background:var(--popover)] [font-family:var(--font-sans,sans-serif)] [white-space:normal]
    [[data-document-zoom-mode="fixed"]_&]:w-max`,
  page: 'box-border w-full min-w-0 overflow-x-visible',
  placeholder: 'w-full [aspect-ratio:3_/_4] bg-accent',
  canvas: 'block w-full [max-width:none] h-auto mx-auto',
  surface: 'relative [max-width:none] mx-auto shadow-lg [&[hidden]]:hidden',
  text: `absolute inset-0 overflow-clip [&_.textLayer]:absolute [&_.textLayer]:inset-0
    [&_.textLayer]:[text-align:initial] [&_.textLayer]:overflow-clip [&_.textLayer]:leading-[1]
    [&_.textLayer]:[letter-spacing:normal] [&_.textLayer]:[word-spacing:normal]
    [&_.textLayer]:[text-size-adjust:none] [&_.textLayer]:[forced-color-adjust:none]
    [&_.textLayer]:[transform-origin:0_0] [&_.textLayer]:[caret-color:CanvasText] [&_.textLayer]:z-0
    [&_.textLayer]:[--text-scale-factor:calc(var(--total-scale-factor)_*_var(--min-font-size))]
    [&_.textLayer]:[--min-font-size-inv:calc(1_/_var(--min-font-size))]
    [&_.textLayer[data-main-rotation="90"]]:[transform:rotate(90deg)_translateY(-100%)]
    [&_.textLayer[data-main-rotation="180"]]:[transform:rotate(180deg)_translate(-100%,-100%)]
    [&_.textLayer[data-main-rotation="270"]]:[transform:rotate(270deg)_translateX(-100%)] [&_:is(span,br)]:absolute
    [&_:is(span,br)]:text-transparent [&_:is(span,br)]:whitespace-pre [&_:is(span,br)]:cursor-text
    [&_:is(span,br)]:[transform-origin:0_0] [&_:is(span,br)]:select-text [&_.textLayer>:not(.markedContent)]:z-1
    [&_.textLayer>:not(.markedContent)]:[--font-height:0] [&_.textLayer>:not(.markedContent)]:[--scale-x:1]
    [&_.textLayer>:not(.markedContent)]:[--rotate:0deg]
    [&_.textLayer>:not(.markedContent)]:[font-size:calc(var(--text-scale-factor)_*_var(--font-height))]
    [&_.textLayer>:not(.markedContent)]:[transform:rotate(var(--rotate))_scaleX(var(--scale-x))_scale(var(--min-font-size-inv))]
    [&_.markedContent_span:not(.markedContent)]:z-1 [&_.markedContent_span:not(.markedContent)]:[--font-height:0]
    [&_.markedContent_span:not(.markedContent)]:[--scale-x:1]
    [&_.markedContent_span:not(.markedContent)]:[--rotate:0deg]
    [&_.markedContent_span:not(.markedContent)]:[font-size:calc(var(--text-scale-factor)_*_var(--font-height))]
    [&_.markedContent_span:not(.markedContent)]:[transform:rotate(var(--rotate))_scaleX(var(--scale-x))_scale(var(--min-font-size-inv))]
    [&_.markedContent]:contents [&_::selection]:[background:var(--accent)]
    [&_::selection]:text-transparent [&_br::selection]:bg-transparent [&_.textLayer_.endOfContent]:block
    [&_.textLayer_.endOfContent]:absolute [&_.textLayer_.endOfContent]:[inset:100%_0_0]
    [&_.textLayer_.endOfContent]:z-0 [&_.textLayer_.endOfContent]:cursor-default
    [&_.textLayer_.endOfContent]:select-none [&_.selecting_.endOfContent]:top-0`,
  status: `flex gap-2 items-center p-2.5 text-muted-foreground text-sm leading-[1.5]
    [.ling-pdf-body-body_&]:text-foreground`,
}

export default styles
