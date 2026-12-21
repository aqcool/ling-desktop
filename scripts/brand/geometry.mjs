// The three overlapping folds of ling's fold-indigo mark, on a 32-unit grid.
export const FLAT_LOGO = {
  tiers: [
    'M11 7H22Q23.5 7 24.5 8.2L28 12.3Q29 13.5 29 15V17L22 16H11Z',
    'M11 14H26Q29 14 29 17V30Q29 32 27 32H12V24H20V16Q20 14 18 14Z',
    'M3 6Q3 4.5 4.3 3.7L10.3.3Q12-.6 12 1.4V22Q12 24 14 24H20L28.5 31.3Q28 32 27 32H9Q7.6 32 6.7 31L3.9 27.6Q3 26.5 3 25Z',
  ],
  tierOpacity: [0.58, 0.8, 1],
  tierRest: [0.34, 0.48, 0.62],
  tierLit: [1, 1, 1],
};

export const flatLogoInner = ({ color = 'currentColor' } = {}) => FLAT_LOGO.tiers.map((path, i) =>
  `<path data-tier="${i}" d="${path}" fill="${color}" fill-opacity="${FLAT_LOGO.tierOpacity[i]}"/>`
).join('');

export const glyphInner = ({ color = 'currentColor' } = {}) => (
  `<path fill="${color}" d="${FLAT_LOGO.tiers.join(' ')}"/>`
);

export const glyphSvg = ({ size = 32, style = '', color } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${style}${glyphInner({ color })}</svg>\n`;

export const flatLogoSvg = ({ color, size = 512 }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${flatLogoInner({ color })}</svg>\n`;

export const appIconSvg = ({ radius = 0, share = 0.7, background = '#fafafa', coral = false } = {}) => {
  const colors = coral
    ? [['#fb7185', '#ffc58e'], ['#a92748', '#f97316'], ['#ff9148', '#e42568']]
    : [['#3452dc', '#9db8ff'], ['#15166c', '#5344ea'], ['#008aff', '#4d30ff']];
  const gradients = colors.map(([start, end], i) => (
    `<linearGradient id="fold${i}" x2="${i === 1 ? 0 : 1}" y2="${i === 0 ? 0 : 1}"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient>`
  )).join('');
  const folds = FLAT_LOGO.tiers.map((d, i) => `<path d="${d}" fill="url(#fold${i})"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 32 32">
  <defs>${gradients}</defs>
  <rect width="32" height="32" rx="${radius}" fill="${background}"/>
  <g transform="translate(${16 * (1 - share)} ${16 * (1 - share)}) scale(${share})">${folds}</g>
</svg>\n`;
};

export const appIconDocument = () => ({
  'fill-specializations': [{ value: { solid: 'srgb:0.98000,0.98000,0.98000,1.00000' } }],
  groups: [{ layers: [{ 'image-name': 'fold.png', name: 'fold', 'glass-specializations': [{ value: false }] }] }],
  'supported-platforms': { circles: ['watchOS'], squares: 'shared' },
});
