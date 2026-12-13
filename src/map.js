// Metres, centred on the middle loading bay. Navigation and art share bounds.
export const HALF_X = 17;
export const HALF_Z = 24;

// Rotate each side 180 degrees so travel distances match, while the skyline
// and paint scheme give each approach a recognisable silhouette.
const half = [
  // x, z, width, depth, height, lower paint, upper paint
  [-6.9, 15.3, 6.5, 2.9, 3.05, 'blue'],
  [ 6.6, 14.6, 6.5, 2.9, 3.05, 'pearl'],
  [13.3,  9.6, 3.1, 6.5, 6.10, 'ink', 'orange'],
  [-13,   8.5, 4.3, 3.0, 3.05, 'orange'],
  [-6.2,  6.6, 3.1, 6.5, 6.10, 'ink', 'pearl'],
  [ 6.3,  5.6, 3.1, 4.8, 3.05, 'blue'],
  [12.1,  0.4, 5.6, 3.1, 3.05, 'pearl'],
];
export const blocks = [
  {x:0, z:0, w:5.6, d:3.1, h:3.05, paint:'orange'},
  ...[1,-1].flatMap(s=>half.map(([x,z,w,d,h,paint,upper])=>({
    x:s*x,z:s*z,w,d,h,paint,upper,
  }))),
];
