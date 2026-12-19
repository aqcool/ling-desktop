/** Tailwind utilities for QuestionComposer. */
const styles = {
  questionTitle: 'ling-question-composer-question-title shrink-0 [timeline-scope:--question-copy]',
  titlePreview: `[max-height:calc(3lh_+_2px)] [margin:0_0_-2px] pb-0.5 overflow-hidden [scroll-timeline:--question-copy_block]
    [animation-name:ling-question-clipped] [animation-fill-mode:both] [animation-timeline:--question-copy]
    [.ling-question-composer-question-title[data-expanded]_&]:[max-height:none]
    [.ling-question-composer-question-title[data-expanded]_&]:animate-none
    [@supports_not_(animation-timeline:scroll())]:[max-height:none]
    [@supports_not_(animation-timeline:scroll())]:animate-none`,
  questionToggle: '[animation-name:ling-copy-toggle-shown] [animation-fill-mode:both] [animation-timeline:--question-copy]',
  optionRow: 'ling-question-composer-option-row [timeline-scope:--description-copy]',
  description: `block w-max max-w-full [max-height:calc(2lh_+_2px)] [margin-bottom:-2px] pb-0.5 overflow-hidden text-sm
    leading-5 [scroll-timeline:--description-copy_block] [animation-name:ling-description-clipped]
    [animation-fill-mode:both] [animation-timeline:--description-copy]
    [.ling-question-composer-option-row[data-expanded]_&]:[max-height:none]
    [.ling-question-composer-option-row[data-expanded]_&]:animate-none
    [@supports_not_(animation-timeline:scroll())]:[max-height:none]
    [@supports_not_(animation-timeline:scroll())]:animate-none`,
  descriptionToggle: '[animation-name:ling-copy-toggle-shown] [animation-fill-mode:both] [animation-timeline:--description-copy]',
  copyToggle: `invisible [.ling-question-composer-question-title[data-expanded]_&]:visible
    [.ling-question-composer-question-title[data-expanded]_&]:animate-none
    [.ling-question-composer-option-row[data-expanded]_&]:visible
    [.ling-question-composer-option-row[data-expanded]_&]:animate-none
    [@supports_not_(animation-timeline:scroll())]:hidden`,
}

export default styles
