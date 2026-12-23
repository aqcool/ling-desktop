function art(e: boolean, id: string) {
  let seed = 7543;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [sky, cloud, mist, far, middle, near, ink, lake] = e
    ? ['#9889dc', '#ffbbaf', '#ffe3c5', '#c591b4', '#9c7aa6', '#514d8c', '#20224b', '#ffa79c']
    : ['#89b7fc', '#e0eaff', '#fff1e5', '#a3a9e4', '#708cdb', '#405faf', '#132b60', '#9abefe'];
  const grad = (name: string, c: string[]) =>
    '<linearGradient id="' +
    id +
    name +
    '" x2="0" y2="1">' +
    c.map((a, i) => '<stop offset="' + i / (c.length - 1) + '" stop-color="' + a + '"/>').join('') +
    '</linearGradient>';
  const paint = (n: string) => 'url(#' + id + n + ')';
  let s =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 290" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
    grad('sky', [sky, cloud, mist]) +
    grad('water', [cloud, lake, near]) +
    grad('fade', ['#0d1b4500', '#0c163ed6']) +
    '<radialGradient id="' +
    id +
    'glow"><stop stop-color="#fff3c8"/><stop offset="1" stop-color="#ffd095" stop-opacity="0"/></radialGradient></defs>';
  const path = (d: string, f: string, o = 1) => '<path d="' + d + '" fill="' + f + '" opacity="' + o + '"/>';
  s +=
    '<path fill="' +
    paint('sky') +
    '" d="M0 0h720v194H0z"/><circle cx="461" cy="108" r="138" fill="' +
    paint('glow') +
    '"/><circle cx="461" cy="108" r="36" fill="#fffae0"/>';
  for (let i = 0; i < 34; i++) {
    const x = rand() * 770 - 35,
      y = rand() * 125 + 20;
    s +=
      '<ellipse cx="' +
      x +
      '" cy="' +
      y +
      '" rx="' +
      (10 + rand() * 100) +
      '" ry="' +
      (0.35 + rand() * 1.5) +
      '" fill="#fff1d1" opacity=".36"/>';
  }
  function ridge(height: number, phase: number, tone: string, amp: number, opacity: number) {
    let d = 'M-5 196';
    for (let x = -5; x <= 725; x += 2) {
      const y =
        height +
        amp * (Math.sin(x / 93 + phase) + Math.cos(x / 43 + phase) * 0.34 + Math.sin(x / 14) * 0.09) +
        Math.cos(x / 6) * 1.1 +
        rand() * 3;
      d += 'L' + x + ' ' + Math.round(y);
    }
    return path(d + 'L725 198Z', tone, opacity);
  }
  s += ridge(135, 2.5, far, 32, 0.46) + ridge(151, 4, middle, 28, 0.54) + ridge(171, 3.64, near, 25, 0.62);
  s += '<path d="M0 184h720v106H0z" fill="' + paint('water') + '"/>';
  for (let i = 0; i < 204; i++) {
    const x = rand() * 720,
      y = 185 + rand() * 108;
    s += path('M' + x + ' ' + y + 'h' + (rand() * 52 + 4) + 'l-4 1.2h-24Z', i % 3 ? cloud : near, 0.29);
  }
  for (let i = 0; i < 55; i++) {
    const x = 437 + rand() * 48,
      y = 185 + rand() * 87;
    s += path('M' + x + ' ' + y + 'h' + (6 + rand() * 32) + 'l-3 1.9h-18Z', '#ffefb0', 0.8);
  }
  s += path('M-10 145Q40 116 102 130Q128 128 152 145Q169 152 194 151L243 175L281 179L307 187H-5Z', ink, 0.94);
  function tree(x: number, y: number, size: number) {
    let a = '';
    for (let k = 0; k < 4; k++) {
      const t = size * (1 - k * 0.18),
        yy = y - k * size * 0.36;
      a += path(
        'M' +
          (x - t * 0.59) +
          ' ' +
          yy +
          'q' +
          t * 0.33 +
          ' ' +
          -t * 0.15 +
          ' ' +
          t * 0.55 +
          ' ' +
          -t * 0.8 +
          'q' +
          t * 0.16 +
          ' ' +
          t * 0.61 +
          ' ' +
          t * 0.58 +
          ' ' +
          t * 0.74 +
          'Z',
        ink,
        0.97
      );
    }
    return a;
  }
  for (let i = 0; i < 86; i++) {
    const x = rand() * 280;
    s += tree(x, 126 + Math.pow(x / 280, 1.5) * 59 + rand() * 9, 3 + rand() * 11);
  }
  s += '<g transform="translate(105 51)" fill="' + ink + '"><path d="M0 -26L3 0H-3Z"/>';
  for (let n = 0; n < 5; n++) {
    const w = 18 + n * 2,
      y = n * 15;
    s += path(
      'M0 ' +
        (y - 6) +
        'Q' +
        w * 0.65 +
        ' ' +
        (y + 7) +
        ' ' +
        (w + 7) +
        ' ' +
        (y + 3) +
        'l-6 6h-' +
        (w * 2 + 2) +
        'l-6-6Q-' +
        w * 0.65 +
        ' ' +
        (y + 7) +
        ' 0 ' +
        (y - 6),
      ink
    );
    s += '<rect x="-' + w * 0.65 + '" y="' + (y + 8) + '" width="' + w * 1.3 + '" height="13"/>';
    for (let j = -2; j <= 2; j++)
      s +=
        '<rect x="' + (j * 4 - 1) + '" y="' + (y + 10) + '" width="2" height="5" fill="' + cloud + '" opacity=".73"/>';
  }
  s += '</g>';
  s += path('M512 194Q550 181 594 183C635 172 665 145 735 146V207Q594 189 512 194', near);
  for (let i = 0; i < 44; i++) {
    const x = 575 + rand() * 155;
    s += tree(x, 192 - (x - 575) * 0.27, 4 + rand() * 14);
  }
  for (const [x, y] of [
    [266, 59],
    [288, 49],
    [302, 65],
    [375, 72],
  ])
    s += path('M' + x + ' ' + y + 'q6-1 10 3q5-7 13-6q-8 2-12 10q-5-5-11-7', ink, 0.84);
  s +=
    '<g transform="translate(542 221)" fill="' +
    ink +
    '"><path d="M-41 -3Q-8 1 42 -4L31 4H-31ZM-25 -3Q-22 -20 -1 -16Q9 -13 10 -2ZM15 -4l3-16h4l3 17"/><circle cx="20" cy="-21" r="3.7"/><path d="M12 -17L44 5" stroke="' +
    ink +
    '" stroke-width="1.7"/></g>';
  s += path('M0 155H720V290H0Z', paint('fade'));
  return s + '</svg>';
}

export function lake(sunset: boolean) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art(sunset, 'lake'));
}
