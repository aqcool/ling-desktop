/** Isolated login documents load this script once, after their loading indicator. */
import { spinMotion } from './loopMotion.ts'

spinMotion(document.querySelector('[data-login-spinner]'))
