/** Tailwind utilities for ModelsSection. */
const styles = {
  section: 'flex flex-col gap-6 [container:models_/_inline-size] min-w-0 text-foreground',
  title: 'm-0 text-2xl font-normal leading-8 text-foreground',
  intro: 'm-0 text-sm leading-5.5 text-muted-foreground',
  notice: 'm-0 text-xs leading-4.5 text-amber-500',
  savedNotice: 'm-0 text-xs leading-4.5 text-green-500',
  toolbar: 'ling-models-section-toolbar flex flex-wrap justify-end gap-2 [margin-bottom:-8px]',
  loginActions: 'flex flex-wrap items-center gap-2 [&_button]:h-auto [&_button]:whitespace-normal [&_button]:wrap-anywhere',
  panel: `grid [grid-template-columns:224px_minmax(0,1fr)] min-h-[36rem]
    [border:1px_solid_var(--border)] rounded-lg overflow-clip
    [@container_models_(max-width:659px)]:[grid-template-columns:minmax(0,1fr)]
    [@container_models_(max-width:659px)]:[grid-template-rows:auto_1fr]
    [@container_models_(max-width:659px)]:min-h-[360px]`,
  providers: `flex flex-col gap-1 p-2 min-w-0 [border-inline-end:1px_solid_var(--border)]
    [@container_models_(max-width:659px)]:flex-row [@container_models_(max-width:659px)]:overflow-x-auto
    [@container_models_(max-width:659px)]:[border-inline-end:none]
    [@container_models_(max-width:659px)]:[border-bottom:1px_solid_var(--border)]
    [@container_models_(max-width:659px)]:empty:hidden`,
  provider: 'min-w-0 shrink-0 justify-start [&>span:first-of-type]:truncate',
  choices: 'flex flex-col empty:hidden [&_button]:w-full [&_button]:justify-start [&_button>span]:flex-1 [&_button>span]:text-start [&_small]:text-muted-foreground',
  details: `ling-models-section-details [--editor-inset:24px] min-w-0
    [@container_models_(max-width:659px)]:[--editor-inset:16px] [@container_models_(max-width:659px)]:[grid-row:2]`,
  empty: 'grid gap-2 [margin-top:min(128px,18vh)] px-5 py-0 text-center text-sm',
  rowCard: `[padding:var(--editor-inset)] wrap-anywhere [&:not([hidden])]:flex [&:not([hidden])]:flex-col
    [&:not([hidden])]:gap-3`,
  addCard: `[padding:var(--editor-inset)] wrap-anywhere [&:not([hidden])]:flex [&:not([hidden])]:flex-col
    [&:not([hidden])]:gap-3 [&:not([hidden])]:gap-4`,
  addPanel: 'flex flex-col gap-3',
  editor: `[.ling-models-section-details_&]:[--editor-inset:inherit]
    [.ling-models-section-details_&]:[--editor-end:var(--editor-inset)]
    [.ling-models-section-details_&]:[background:none] [.ling-models-section-details_&]:p-0
    [.ling-models-section-details_&]:gap-3 [--editor-inset:16px] [--editor-end:14px]
    rounded-lg bg-muted px-4 py-3.5 flex flex-col
    gap-3.5 [&_:is(input,select,button)]:[scroll-margin-bottom:84px]
    [&[data-footer-note]_:is(input,select,button)]:[scroll-margin-bottom:224px]`,
  editorFooterSticky: `ling-models-section-editor-footer-sticky
    [.ling-models-section-details_&]:bg-popover sticky bottom-0 z-2
    [flex-flow:row_wrap] items-center [gap:8px_12px]
    [margin:0_calc(-1_*_var(--editor-inset))_calc(-1_*_var(--editor-end))] [padding:12px_var(--editor-inset)]
    [border-top:1px_solid_var(--border)] bg-muted`,
  editorActions: `[.ling-models-section-details_&]:flex-wrap flex justify-end gap-2
    [.ling-models-section-editor-footer-sticky>&]:ml-auto`,
  input: 'min-w-0 w-full [select&]:max-w-[240px] [.ling-models-section-field-pair_select&]:max-w-none',
  rowHead: 'flex items-center flex-wrap min-w-0 gap-2 [&>:is(img,svg)]:flex-none [&>:is(img,svg)]:w-5 [&>:is(img,svg)]:h-5',
  rowIdentity: 'flex items-center flex-wrap min-w-0 gap-2 [&>:is(img,svg)]:flex-none [&>:is(img,svg)]:w-5 [&>:is(img,svg)]:h-5',
  rowName: 'text-base leading-6 font-semibold',
  keyDetails: '[&_[data-slot=collapsible-trigger]]:text-xs [&_[data-slot=collapsible-trigger]]:text-muted-foreground [&_[data-slot=collapsible-trigger]]:font-normal [&_[data-slot=collapsible-trigger]]:cursor-pointer',
  authorization: `ling-models-section-authorization flex flex-col gap-3 p-4 [border:1px_solid_var(--border)]
    rounded-lg bg-muted text-xs font-medium leading-5`,
  rowTag: `flex-none px-1.5 py-px [border:1px_solid_var(--input)] rounded-sm
    text-xs leading-4 text-muted-foreground`,
  credentialDot: 'box-border inline-block flex-none w-[7px] h-[7px] ms-auto rounded-full ',
  credentialDotConfigured: '[background:var(--color-green-500)]',
  credentialDotMissing: '[background:var(--color-amber-500)]',
  accountStatus: `inline-flex flex-none items-center gap-1.5 text-sm leading-5
    text-green-500`,
  rowActions: 'ling-models-section-row-actions inline-flex items-center gap-1 ml-auto',
  textAction: 'disabled:opacity-40 disabled:cursor-default px-0.5 py-0 underline [text-underline-offset:2px]',
  addModelButton: 'ling-models-section-add-model-button',
  iconButton: 'ling-models-section-icon-button [.ling-models-section-model-entry[data-invalid]>.ling-models-section-model-row>&]:mt-0.5',
  foldToggle: 'ling-models-section-fold-toggle inline-flex items-center gap-0.5 [margin-left:-4px] pl-1 pr-0.5 py-0.5',
  customizedSummary: `focus-visible:outline-none
    focus-visible:ring-[3px] focus-visible:ring-ring/50 flex
    items-center gap-1.5 w-fit px-1 py-0.5 [margin-left:-4px] rounded-sm cursor-pointer
    text-xs leading-4.5 font-medium text-muted-foreground [list-style:none]
    [&::before]:content-[''] [&::before]:w-[5px] [&::before]:h-[5px]
    [&::before]:[border-right:1.5px_solid_currentcolor] [&::before]:[border-bottom:1.5px_solid_currentcolor]
    [&::before]:[transform:rotate(-45deg)_translate(-1px,-1px)] [&::before]:[transition:transform_120ms_ease]
    [.ling-models-section-retry-fold[data-state=open]>&::before]:[transform:rotate(45deg)_translate(-1px,-1px)]
    [.ling-models-section-retry-fold>&]:font-normal
    [.ling-models-section-retry-fold>&]:text-muted-foreground hover:text-foreground
    motion-reduce:[&::before]:transition-none`,
  fieldPair: `ling-models-section-field-pair grid [grid-template-columns:repeat(2,minmax(0,1fr))] items-start gap-3
    [@media(width_<=_560px)]:[grid-template-columns:minmax(0,1fr)]`,
  editorHeader: 'flex items-baseline gap-2',
  editorTitle: 'text-sm leading-5.5 font-medium text-foreground',
  editorRoute: 'text-xs leading-4.5 text-muted-foreground',
  field: 'flex flex-col gap-1.5',
  fieldLabel: 'inline-flex items-center gap-2.5 text-xs leading-4.5 font-medium text-muted-foreground',
  advancedHint: 'm-0 text-xs leading-4.5 text-muted-foreground',
  editorFooter: 'flex flex-col gap-3 [.ling-models-section-add-block>&]:mt-3',
  editorNotes: 'flex flex-col gap-1 min-w-0 empty:hidden [.ling-models-section-editor-footer-sticky>&]:[flex:1_1_200px]',
  addBlock: 'ling-models-section-add-block flex flex-col gap-3',
  fold: `flex flex-col gap-3 pt-3 [border-top:1px_solid_var(--border)]
    [.ling-models-section-details_&:has(.ling-models-section-add-model-button)]:pt-0
    [.ling-models-section-details_&:has(.ling-models-section-add-model-button)]:border-0
    [.ling-models-section-details_&:has(.ling-models-section-add-model-button)]:gap-1
    [.ling-models-section-details_&:has(.ling-models-section-add-model-button)_:is(.ling-models-section-fold-title,.ling-models-section-fold-toggle)]:text-sm
    [.ling-models-section-details_&:has(.ling-models-section-add-model-button)_:is(.ling-models-section-fold-title,.ling-models-section-fold-toggle)]:font-normal
    [.ling-models-section-details_&:has(.ling-models-section-add-model-button)_:is(.ling-models-section-fold-title,.ling-models-section-fold-toggle)]:text-muted-foreground`,
  foldHead: 'flex flex-wrap items-center [gap:4px_8px] min-h-7',
  foldTitle: 'ling-models-section-fold-title [font:inherit] text-sm leading-5 font-medium text-foreground',
  foldMeta: 'text-xs leading-4.5 text-muted-foreground',
  foldActions: 'inline-flex items-center gap-1 ml-auto',
  foldBody: 'flex flex-col gap-3 [&[hidden]]:hidden',
  modelEmpty: `m-0 p-3 [border:1px_dashed_var(--input)] rounded-lg
    text-muted-foreground text-xs leading-4.5`,
  modelList: `[--model-row-gap:0px] [border:1px_solid_var(--border)] rounded-md
    [container-type:inline-size] flex flex-col [gap:var(--model-row-gap)] empty:hidden`,
  modelEntry: `ling-models-section-model-entry [container:model-row_/_inline-size] grid
    [grid-template-columns:minmax(0,1fr)_minmax(0,1fr)_32px_32px] gap-x-1.5 relative pl-3 pr-2 py-1
    [.ling-models-section-model-entry+&]:[border-top:1px_solid_var(--border)]
    [&[data-invalid]:not(:has(>.ling-models-section-model-row[data-expanded]))]:[border-color:var(--destructive)]
    [&[draggable='true']]:cursor-grab
    [@media(hover:hover)]:[&:has(.ling-models-section-model-summary:hover)]:bg-accent data-[dragging]:opacity-50
    data-[drop-target]:z-1 [&::before]:content-[''] [&::before]:absolute [&::before]:z-1 [&::before]:left-0
    [&::before]:right-0 [&::before]:[height:calc(var(--model-row-gap)_/_2_+_1px)] [&::after]:content-['']
    [&::after]:absolute [&::after]:z-1 [&::after]:left-0 [&::after]:right-0
    [&::after]:[height:calc(var(--model-row-gap)_/_2_+_1px)]
    [&::before]:[top:calc(-1_*_(var(--model-row-gap)_/_2_+_1px))]
    [&::after]:[bottom:calc(-1_*_(var(--model-row-gap)_/_2_+_1px))] [&[data-drop-target='before']::before]:h-3
    [&[data-drop-target='before']::before]:[background:linear-gradient(55deg,transparent_calc(50%_-_1px),var(--primary)_calc(50%_-_1px)_calc(50%_+_1px),transparent_calc(50%_+_1px))_0_0_/_5px_7px_no-repeat,linear-gradient(125deg,transparent_calc(50%_-_1px),var(--primary)_calc(50%_-_1px)_calc(50%_+_1px),transparent_calc(50%_+_1px))_0_5px_/_5px_7px_no-repeat,linear-gradient(var(--primary)_0_0)_4px_5px_/_calc(100%_-_4px)_2px_no-repeat]
    [&[data-drop-target='after']::after]:h-3
    [&[data-drop-target='after']::after]:[background:linear-gradient(55deg,transparent_calc(50%_-_1px),var(--primary)_calc(50%_-_1px)_calc(50%_+_1px),transparent_calc(50%_+_1px))_0_0_/_5px_7px_no-repeat,linear-gradient(125deg,transparent_calc(50%_-_1px),var(--primary)_calc(50%_-_1px)_calc(50%_+_1px),transparent_calc(50%_+_1px))_0_5px_/_5px_7px_no-repeat,linear-gradient(var(--primary)_0_0)_4px_5px_/_calc(100%_-_4px)_2px_no-repeat]
    [&[data-drop-target='before']::before]:[top:calc(-1_*_(var(--model-row-gap)_/_2_+_6px))]
    [&[data-drop-target='after']::after]:[bottom:calc(-1_*_(var(--model-row-gap)_/_2_+_6px))]`,
  modelRow: `ling-models-section-model-row [.ling-models-section-model-entry[data-invalid]>&]:items-start grid
    [grid-column:1_/_-1] [grid-template-columns:subgrid] items-center gap-1.5
    [@container_model-row_(max-width:440px)]:[grid-template-columns:minmax(0,1fr)_32px_32px]`,
  modelGrip: `absolute top-1/2 left-[7px] inline-flex text-muted-foreground opacity-0
    pointer-events-none [transform:translateY(-50%)]
    [.ling-models-section-model-entry[data-dragging]>&]:opacity-100
    [.ling-models-section-model-drag-preview_&]:opacity-100
    [@media(hover:hover)]:[.ling-models-section-model-entry:hover>&]:opacity-100`,
  modelSummary: `ling-models-section-model-summary [grid-column:1_/_3] flex items-center gap-2 min-w-0 min-h-8
    [.ling-models-section-model-entry:not([draggable='true'])_&:has(+.ling-models-section-icon-button)]:cursor-pointer
    [&>:is(img,svg)]:flex-none [&>:is(img,svg)]:w-3.5 [&>:is(img,svg)]:h-3.5
    [@container_model-row_(max-width:440px)]:[grid-column:1]`,
  modelSwitch: '[.ling-models-section-model-row_&]:[grid-column:-2]',
  modelSummaryId: `[flex:0_1_auto] min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-5.5
    text-foreground data-[unnamed]:text-muted-foreground`,
  capacity: `flex-none [border:1px_solid_var(--border)] rounded-sm px-[5px] py-0
    bg-muted text-muted-foreground text-xs leading-4.5
    [font-family:var(--font-mono)]`,
  vision: `flex-none [border:1px_solid_var(--border)] rounded-sm px-[5px] py-0
    bg-muted text-muted-foreground text-xs leading-4.5 rounded-full
     text-xs leading-4 [@container_model-row_(max-width:310px)]:hidden`,
  modelNameLabel: 'hidden [@container_model-row_(max-width:440px)]:block',
  modelName: `[@container_model-row_(max-width:440px)]:[.ling-models-section-model-row_&]:[grid-column:1_/_-1]
    [@container_model-row_(max-width:440px)]:[.ling-models-section-model-row_&]:[grid-row:2]
    [@container_model-row_(max-width:440px)]:[.ling-models-section-model-row_&]:pt-1.5`,
  modelAdvanced: `[@container_model-row_(max-width:440px)]:[.ling-models-section-model-row>&]:[grid-column:1_/_-1]
    [@container_model-row_(max-width:440px)]:[.ling-models-section-model-row>&]:[grid-template-columns:repeat(2,minmax(0,1fr))]
    [@container_model-row_(max-width:440px)]:[.ling-models-section-model-row>&]:gap-x-2 grid [grid-column:1_/_3]
    [grid-template-columns:subgrid] gap-y-4 px-0 pt-4 pb-1.5`,
  modelDragPreview: 'ling-models-section-model-drag-preview bg-muted',
  retryBody: 'flex flex-col gap-3 mt-1',
  retryCodeChoices: 'grid [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))] [gap:6px_16px]',
  retryCodeAdd: 'flex gap-2 mt-2',
  retryCount: '[width:max(112px,calc((100%_-_16px)_/_3))] max-w-full',
  retryBackoff: 'grid [grid-template-columns:repeat(auto-fit,minmax(112px,1fr))] items-end [gap:12px_8px] pt-2',
  modelField: 'flex flex-col min-w-0 gap-1.5',
  modelInputTypes: '[grid-column:1_/_-1] min-w-0 m-0 p-0 border-none [&_legend]:p-0 [&_legend]:mb-1.5',
  modelInputChoices: 'flex flex-wrap gap-4 min-h-8 items-center',
  modelFieldLabel: 'text-muted-foreground text-xs leading-4.5',
  modelReasoning: '[grid-column:1_/_-1] flex flex-col gap-1.5 min-w-0',
  modelReasoningLabel: 'inline-flex items-center gap-1.5',
  modelReasoningHead: 'flex items-center justify-between gap-2',
  modelReasoningRow: `ling-models-section-model-reasoning-row grid [grid-template-columns:minmax(0,1fr)_minmax(0,1fr)_auto]
    items-center gap-1.5`,
  selectInput: '[.ling-models-section-model-reasoning-row_&]:[max-width:none] appearance-auto',
  modelReasoningValueInput: '[font-family:var(--font-mono)] text-sm',
  keyInput: 'relative',
  keyDisplay: 'ling-models-section-key-display flex items-center gap-1 min-h-8',
  keyDisplayValue: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-5.5 text-foreground',
  keyInputFilled: 'pr-10',
  keyToggle: 'absolute end-0.5 top-1/2 -translate-y-1/2',
  error: 'm-0 text-xs leading-4.5 text-destructive',
  failure: 'flex flex-col gap-1 min-w-0',
  guideNote: 'm-0 text-xs leading-4.5',
  guideLink: 'text-primary no-underline hover:underline',
  deleteDialog: '[width:min(480px,100%)]',
  hiddenLabel: 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap',
  switchThumb: 'motion-reduce:transition-none',
  fetchDialog: `max-w-[520px] 
    `,
  candidateToolbar: 'flex items-center gap-2 mb-1.5',
  candidateSearch: 'min-w-0 [flex:1_1_240px]',
  candidateList: 'flex flex-col gap-0.5 max-h-[320px] m-0 overflow-y-auto p-0 [list-style:none]',
  candidate: 'rounded-md',
  candidateLabel: 'flex items-center gap-2 px-2 py-1.5 cursor-pointer',
  candidateId: `flex-auto min-w-0 [font-family:var(--font-mono)] text-sm overflow-hidden text-ellipsis
    whitespace-nowrap`,
  candidateEmpty: 'mx-0 my-6 text-muted-foreground text-sm leading-5 text-center',
  sectionHeader: 'flex flex-col gap-1',
  retryFold: 'ling-models-section-retry-fold',
}

export default styles
