// Pixel-art climbing coach for the Train tab: beanie, baggy tee, baggy jogger-cuff
// climbing pants, and climbing shoes. Drawn with plain Views (no image assets),
// so it stays crisp at any size. Edit the SPRITE grid to change the look.
import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

// One character per pixel; '.' is transparent. Every row must be the same width.
const SPRITE = [
  '.....KKKKKK.....',
  '....KYYYYYYK....',
  '...KYYYYYYYYK...',
  '...KyyyyyyyyK...',
  '...KHSSSSSSHK...',
  '...KSKSSSSKSK...',
  '...KSSSSSSSSK...',
  '...KSSSssSSSK...',
  '....KKSSSSKK....',
  '..KKTTKSSKTTKK..',
  '.KTTTTTTTTTTTTK.',
  'KTTTTTTTTTTTTTTK',
  'KTTKTTTTTTTTKTTK',
  'KttKTTTTTTTTKttK',
  '.KWKTTTTTTTTKWK.',
  '.KKKttttttttKKK.',
  '...KPPPPPPPPK...',
  '..KPPPPPPPPPPK..',
  '..KPPPPKKPPPPK..',
  '..KPpPPKKPPpPK..',
  '..KPPpPKKPpPPK..',
  '...KppK..KppK...',
  '.KOOOOK..KOOOOK.',
  '.KooooK..KooooK.',
];

const PALETTE: Record<string, string> = {
  K: '#0E1712', // outline
  Y: '#D9A441', // beanie
  y: '#B5832C', // beanie brim
  H: '#3B2A1E', // hair
  S: '#E2AE82', // skin
  s: '#B97A55', // mouth
  W: '#F4F1E8', // chalky hands
  T: '#C46A3C', // baggy tee
  t: '#9A4F2B', // tee shadow and hem
  P: '#8E8C70', // baggy pants
  p: '#6C6A52', // pant folds and cuffs
  O: '#D9472B', // climbing shoes
  o: '#2A2A2A', // sticky rubber
};

const COLS = SPRITE[0].length;
const ROWS = SPRITE.length;

// Merge each row into runs of one color, so the sprite is ~100 Views instead of ~400.
const RUNS = SPRITE.flatMap((row, y) => {
  const runs: { x: number; y: number; w: number; color: string }[] = [];
  let x = 0;
  while (x < row.length) {
    const ch = row[x];
    let end = x + 1;
    while (end < row.length && row[end] === ch) end++;
    if (ch !== '.') runs.push({ x, y, w: end - x, color: PALETTE[ch] });
    x = end;
  }
  return runs;
});

type Props = {
  /** Size of one sprite pixel, in points. */
  pixel?: number;
  /** Bob faster while the coach is "thinking". */
  busy?: boolean;
};

export function PixelCoach({ pixel = 3, busy = false }: Props) {
  const [bob] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const duration = busy ? 220 : 700;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration, easing: Easing.step0, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration, easing: Easing.step0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, busy]);

  // Step easing keeps the bob in whole sprite pixels, like a retro idle animation.
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -pixel] });

  return (
    <Animated.View
      style={{ width: COLS * pixel, height: ROWS * pixel, transform: [{ translateY }] }}
      accessibilityRole="image"
      accessibilityLabel="Your pixel climbing coach"
    >
      {RUNS.map((r, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: r.x * pixel,
            top: r.y * pixel,
            width: r.w * pixel,
            height: pixel,
            backgroundColor: r.color,
          }}
        />
      ))}
    </Animated.View>
  );
}
