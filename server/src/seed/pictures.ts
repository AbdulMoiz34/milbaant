import sharp from 'sharp';

/** Simple drawn pictures for demo records. They are stamped so nobody mistakes them for real photos. */
export type PictureKind = 'boxes' | 'pot' | 'bread' | 'fruit' | 'grocery' | 'blankets' | 'handover' | 'doorstep' | 'doorstep_bag' | 'document';

const stamp = (w: number, h: number) =>
  `<g font-family="Helvetica, Arial, sans-serif" font-weight="700"><rect x="${w - 206}" y="${h - 56}" width="186" height="36" rx="8" fill="#10362B" fill-opacity=".9"/><text x="${w - 113}" y="${h - 32}" font-size="17" fill="#F6F8F4" text-anchor="middle">DEMO IMAGE</text></g>`;

const box = (x: number, y: number, a: string, b: string, c: string) => `
  <g transform="translate(${x} ${y})">
    <rect x="0" y="0" width="230" height="170" rx="18" fill="#fff"/>
    <rect x="12" y="12" width="126" height="146" rx="12" fill="${a}"/>
    <rect x="146" y="12" width="72" height="68" rx="12" fill="${b}"/>
    <rect x="146" y="90" width="72" height="68" rx="12" fill="${c}"/>
    <g fill="#fff" fill-opacity=".55">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<ellipse cx="${36 + (i % 3) * 38}" cy="${40 + Math.floor(i / 3) * 44}" rx="11" ry="4" transform="rotate(${i * 37} ${36 + (i % 3) * 38} ${40 + Math.floor(i / 3) * 44})"/>`).join('')}</g>
  </g>`;

const bag = (color: string) =>
  `<path d="M20 60h192l18 400H2z" fill="${color}"/><path d="M20 60c20-60 172-60 192 0z" fill="#B99A60"/><rect x="50" y="190" width="132" height="120" rx="12" fill="#F6F2E6"/><rect x="70" y="222" width="92" height="12" rx="6" fill="#0E4A38"/><rect x="70" y="250" width="64" height="12" rx="6" fill="#8FA69A"/>`;
const door =
  '<rect width="960" height="720" fill="#E9E2D3"/><rect x="330" y="60" width="300" height="500" rx="10" fill="#2F6B58"/><rect x="360" y="96" width="240" height="190" rx="8" fill="#3C7C67"/><rect x="360" y="312" width="240" height="210" rx="8" fill="#3C7C67"/><circle cx="596" cy="312" r="12" fill="#E3B65B"/><rect x="0" y="560" width="960" height="160" fill="#CDBE9F"/>';

const scenes: Record<PictureKind, () => string> = {
  boxes: () => `<rect width="960" height="720" fill="#DCE8DF"/>${[0, 1, 2].map((r) => [0, 1, 2].map((c) => box(82 + c * 268, 62 + r * 206, ['#E9B44C', '#D98A3D', '#EBC67A'][c]!, ['#6FA05C', '#B5523B', '#7DAA68'][(c + r) % 3]!, ['#F0E3C4', '#8DB580', '#E2D3AE'][(c + r + 1) % 3]!)).join('')).join('')}`,
  pot: () => `<rect width="960" height="720" fill="#E6E9E1"/><ellipse cx="480" cy="610" rx="330" ry="44" fill="#C6CEC4"/><path d="M190 270h580l-40 270c-8 50-60 70-110 70H340c-50 0-102-20-110-70z" fill="#7E8C8A"/><path d="M190 270h580l-10 66H200z" fill="#95A3A0"/><ellipse cx="480" cy="270" rx="300" ry="78" fill="#AEBBB8"/><ellipse cx="480" cy="274" rx="262" ry="60" fill="#D99A3A"/>${Array.from({ length: 34 }, (_, i) => `<ellipse cx="${262 + ((i * 83) % 440)}" cy="${246 + ((i * 29) % 56)}" rx="15" ry="5" fill="${i % 4 ? '#F2D184' : '#A64B2A'}" transform="rotate(${(i * 47) % 180} ${262 + ((i * 83) % 440)} ${246 + ((i * 29) % 56)})"/>`).join('')}<path d="M170 330c-50 6-54 96 26 98M790 330c50 6 54 96-26 98" fill="none" stroke="#5F6D6B" stroke-width="20"/>`,
  bread: () => `<rect width="960" height="720" fill="#EFE8DA"/>${[0, 1, 2, 3, 4, 5].map((i) => `<g transform="translate(${100 + (i % 3) * 268} ${120 + Math.floor(i / 3) * 270})"><rect x="0" y="40" width="224" height="150" rx="34" fill="#C98A45"/><path d="M0 100C0 20 60 0 112 0s112 20 112 100z" fill="#DDA45E"/><path d="M50 60l36-26M100 52l36-26M150 60l36-26" stroke="#F3D3A2" stroke-width="10" stroke-linecap="round"/></g>`).join('')}`,
  fruit: () => `<rect width="960" height="720" fill="#E3EBDD"/><rect x="110" y="250" width="740" height="360" rx="20" fill="#A9794A"/><g fill="#BD8C5B">${[0, 1, 2].map((i) => `<rect x="110" y="${330 + i * 92}" width="740" height="62"/>`).join('')}</g>${Array.from({ length: 21 }, (_, i) => `<circle cx="${165 + (i % 7) * 105 + (Math.floor(i / 7) % 2) * 26}" cy="${262 - Math.floor(i / 7) * 62}" r="56" fill="${['#E2882F', '#C9402F', '#8DB04A'][i % 3]}"/>`).join('')}`,
  grocery: () => `<rect width="960" height="720" fill="#E8E6DC"/>${[0, 1, 2].map((i) => `<g transform="translate(${96 + i * 268} 150)">${bag(['#D9C08F', '#CFB37C', '#DEC89C'][i]!)}</g>`).join('')}`,
  blankets: () => `<rect width="960" height="720" fill="#E4E8EA"/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${180 + (i % 2) * 14}" y="${120 + i * 84}" width="600" height="76" rx="36" fill="${['#31695A', '#C96F2B', '#8FA8A0', '#B5503A', '#D9B365', '#46705F'][i]}"/><rect x="${230 + (i % 2) * 14}" y="${152 + i * 84}" width="500" height="8" rx="4" fill="#fff" fill-opacity=".45"/>`).join('')}`,
  handover: () => `<rect width="960" height="720" fill="#D9E4DD"/><rect x="0" y="520" width="960" height="200" fill="#B9C9BF"/>${box(240, 330, '#E9B44C', '#6FA05C', '#F0E3C4')}${box(490, 330, '#D98A3D', '#B5523B', '#8DB580')}<g transform="translate(365 150)">${box(0, 0, '#EBC67A', '#7DAA68', '#E2D3AE')}</g>`,
  doorstep: () => `${door}<g transform="translate(650 440) scale(.9)">${box(0, 0, '#E9B44C', '#6FA05C', '#F0E3C4')}</g>`,
  doorstep_bag: () => `${door}<g transform="translate(660 330) scale(.66)">${bag('#D9C08F')}</g>`,
  document: () => `<rect width="960" height="720" fill="#D7DDD8"/><rect x="190" y="60" width="580" height="600" rx="8" fill="#fff"/><rect x="250" y="120" width="280" height="22" rx="6" fill="#10362B"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="250" y="${190 + i * 44}" width="${[460, 430, 460, 380, 450, 410, 260][i]}" height="12" rx="6" fill="#C5CEC8"/>`).join('')}<circle cx="650" cy="560" r="50" fill="none" stroke="#C96F2B" stroke-width="8"/><g font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="22" fill="#C96F2B"><text x="250" y="566">Sample only, not a real document</text></g>`,
};

export async function drawPicture(kind: PictureKind): Promise<{ buffer: Buffer; width: number; height: number }> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 960 720">${scenes[kind]()}${stamp(960, 720)}</svg>`;
  return { buffer: await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer(), width: 960, height: 720 };
}
