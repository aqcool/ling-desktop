export const LINEAR_URL_CASES: ReadonlyArray<readonly [url: string, identifier: string | null]> = [
  ['https://linear.app/ling/issue/ENG-12', 'ENG-12'],
  ['https://linear.app/ling/issue/eng-12/broken-login', 'ENG-12'],
  ['https://www.linear.app/ling/issue/OPE-282?foo=1#c', 'OPE-282'],
  ['http://LINEAR.app/ling/issue/a1-7/', 'A1-7'],
  ['https://linear.app/issue/ENG-12', null],
  ['https://linear.app/ling/project/ENG-12', null],
  ['https://linear.app/ling/issue/12', null],
  ['https://linear.app.evil.test/ling/issue/ENG-12', null],
  ['https://example.com/ling/issue/ENG-12', null],
  ['linear://ling/issue/ENG-12', null],
  ['ENG-12', null],
  ['', null],
];
