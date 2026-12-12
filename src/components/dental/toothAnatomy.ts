import type { PalmerQuadrant } from '../../utils/palmer';

export type AnatomicalToothFamily =
  | 'CENTRAL_INCISOR'
  | 'LATERAL_INCISOR'
  | 'CANINE'
  | 'PREMOLAR_DOUBLE'
  | 'PREMOLAR_SINGLE'
  | 'MOLAR_THREE_ROOT'
  | 'MOLAR_TWO_ROOT';

export interface ToothAnatomyGeometry {
  family: AnatomicalToothFamily;
  persianName: string;
  crownPath: string;
  enamelHighlightPath: string;
  rootPath: string;
  rootHighlightPaths: string[];
  furcationShadowPath?: string;
  fissurePaths: string[];
  canalPaths: string[];
  pulpChamberPath: string;
  cariesPath: string;
  fracturePath: string;
  sealantPath: string;
  tartarPath: string;
  veneerPath: string;
  inlayPath: string;
  apicalCenter: { x: number; y: number };
  crownCenterY: number;
  crownWidth: number;
}

/**
 * Returns standard two-digit FDI code (e.g. '16', '46', '55') from Palmer quadrant & position.
 */
export function getFdiFromPalmer(
  quadrant: PalmerQuadrant | string,
  toothId: string | number
): string {
  const q = String(quadrant).toUpperCase();
  const token = String(toothId).toUpperCase();
  const primaryMap: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5 };
  if (token in primaryMap) {
    const qDigit = q === 'UR' ? 5 : q === 'UL' ? 6 : q === 'LL' ? 7 : 8;
    return `${qDigit}${primaryMap[token]}`;
  }
  const qDigit = q === 'UR' ? 1 : q === 'UL' ? 2 : q === 'LL' ? 3 : 4;
  return `${qDigit}${token}`;
}

/**
 * Normalizes tooth position (1..8 permanent, A..E primary) into an anatomical tooth family
 * matching standard upper/lower dental morphology.
 */
export function getToothFamily(
  quadrant: PalmerQuadrant | string,
  toothId: string | number
): { family: AnatomicalToothFamily; persianName: string } {
  const isUpper = String(quadrant).startsWith('U');
  const token = String(toothId).toUpperCase();

  switch (token) {
    case '1':
    case 'A':
      return {
        family: 'CENTRAL_INCISOR',
        persianName: token === 'A' ? 'سانترال شیری' : 'ثنایای میانی (سانترال)',
      };
    case '2':
    case 'B':
      return {
        family: 'LATERAL_INCISOR',
        persianName: token === 'B' ? 'لترال شیری' : 'ثنایای کناری (لترال)',
      };
    case '3':
    case 'C':
      return {
        family: 'CANINE',
        persianName: token === 'C' ? 'نیش شیری' : 'نیش (کانین)',
      };
    case '4':
      return {
        family: isUpper ? 'PREMOLAR_DOUBLE' : 'PREMOLAR_SINGLE',
        persianName: 'آسیای کوچک اول (پرمولر ۱)',
      };
    case '5':
      return {
        family: 'PREMOLAR_SINGLE',
        persianName: 'آسیای کوچک دوم (پرمولر ۲)',
      };
    case 'D':
      return {
        family: isUpper ? 'MOLAR_THREE_ROOT' : 'MOLAR_TWO_ROOT',
        persianName: 'آسیای اول شیری',
      };
    case '6':
      return {
        family: isUpper ? 'MOLAR_THREE_ROOT' : 'MOLAR_TWO_ROOT',
        persianName: 'آسیای بزرگ اول (مولر ۱)',
      };
    case '7':
    case 'E':
      return {
        family: isUpper ? 'MOLAR_THREE_ROOT' : 'MOLAR_TWO_ROOT',
        persianName: token === 'E' ? 'آسیای دوم شیری' : 'آسیای بزرگ دوم (مولر ۲)',
      };
    case '8':
    default:
      return {
        family: isUpper ? 'MOLAR_THREE_ROOT' : 'MOLAR_TWO_ROOT',
        persianName: 'آسیای بزرگ سوم (دندان عقل)',
      };
  }
}

/**
 * Generates clinical anatomical tooth vector geometry in a 100 x 136 canonical UPPER-jaw space
 * (roots pointing UP y=6..69, crown pointing DOWN y=65..127).
 * For LOWER jaw, DentalChart vertically mirrors the tooth group cleanly around y=68.
 *
 * Vectors sculpted according to Wheeler's Dental Anatomy & modern digital odontogram standards:
 * - Central/Lateral Incisors: Slender tapering single root with subtle apical distal curve, shovel-shaped incisal edge.
 * - Canine: Sturdy, elongated single root, prominent pointed incisal cusp.
 * - Premolar (Bicuspid): Two bifurcated roots (Upper 4) or graceful single root (Upper 5 / Lower), 2 distinct cusps.
 * - Molar: Upper molars have 3 gracefully flared divergent roots (Mesiobuccal, Distobuccal, Palatal);
 *          Lower molars have 2 divergent curved roots (Mesial, Distal).
 */
export function getUpperCanonicalGeometry(
  quadrant: PalmerQuadrant | string,
  toothId: string | number
): ToothAnatomyGeometry {
  const { family, persianName } = getToothFamily(quadrant, toothId);

  switch (family) {
    case 'CENTRAL_INCISOR':
      return {
        family,
        persianName,
        // Elegant tapered root with natural cervical constriction at y=69
        rootPath:
          'M 37,69 C 37,48 42,24 49.5,8 C 50.8,6 52.5,7.5 53.5,10.5 C 59,25 62,48 62,69 Z',
        rootHighlightPaths: ['M 46,63 C 46,45 48,27 50.5,12'],
        // Shovel-shaped anatomical crown with rounded disto-incisal angle
        crownPath:
          'M 33.5,69 C 31,84 30.5,106 33.5,121 C 38,124.5 61,124.5 66.5,121 C 69.5,106 69,84 66.5,69 C 58,64 42,64 33.5,69 Z',
        enamelHighlightPath:
          'M 36,75 C 34.5,88 35,105 38.5,116 C 41,118 44.5,116 45,102 C 45,88 42,77 36,75 Z',
        fissurePaths: ['M 38,118 Q 50,115 62,118', 'M 44,83 Q 50,88 56,83'],
        canalPaths: ['M 50,81 L 50,14'],
        pulpChamberPath: 'M 45,81 Q 50,69 55,81 Q 50,86 45,81 Z',
        cariesPath: 'M 53,95 C 58,92 65,95 64,103 C 63,109 56,110 53,105 Z',
        fracturePath: 'M 62,88 L 53,99 L 58,107 L 48,122',
        sealantPath: 'M 41,104 Q 50,101 59,104 Q 50,109 41,104 Z',
        tartarPath: 'M 34,71 Q 50,66 66,71 L 64,76 Q 50,72 36,76 Z',
        veneerPath:
          'M 35,73 C 33,87 33,106 36,119 C 43,122 57,122 64,119 C 67,106 67,87 65,73 Q 50,68 35,73 Z',
        inlayPath: 'M 44,92 Q 50,88 56,92 L 56,108 Q 50,112 44,108 Z',
        apicalCenter: { x: 50.5, y: 9 },
        crownCenterY: 96,
        crownWidth: 38,
      };

    case 'LATERAL_INCISOR':
      return {
        family,
        persianName,
        // Slender root with slight distal apical curvature
        rootPath:
          'M 39,69 C 39,49 43,24 51,9.5 C 52.5,8 54.5,10 55.5,14 C 59.5,29 60.5,50 60.5,69 Z',
        rootHighlightPaths: ['M 47,63 C 47,46 49,28 52,15'],
        crownPath:
          'M 36,69 C 33.5,83 34,105 37.5,118.5 C 42.5,122.5 56.5,122.5 62.5,118.5 C 65.5,105 66,83 63.5,69 C 57,64.5 43,64.5 36,69 Z',
        enamelHighlightPath:
          'M 38.5,75 C 37,89 37.5,104 41,114 C 43.5,116 46,114 46,102 C 46,88 43,77 38.5,75 Z',
        fissurePaths: ['M 40,116 Q 50,113 60,116'],
        canalPaths: ['M 50,81 C 50,60 51,37 52.5,16'],
        pulpChamberPath: 'M 45.5,81 Q 50,71 54.5,81 Q 50,86 45.5,81 Z',
        cariesPath: 'M 38,94 C 42,91 48,95 47,103 C 46,108 40,109 37,105 Z',
        fracturePath: 'M 38,89 L 47,100 L 42,108 L 52,120',
        sealantPath: 'M 42,102 Q 50,99 58,102 Q 50,107 42,102 Z',
        tartarPath: 'M 36.5,71 Q 50,67 63.5,71 L 62,76 Q 50,72 38,76 Z',
        veneerPath:
          'M 37,73 C 35,87 35.5,105 38.5,117 C 44,120 56,120 61.5,117 C 64,105 64.5,87 63,73 Q 50,69 37,73 Z',
        inlayPath: 'M 45,92 Q 50,88 55,92 L 55,107 Q 50,111 45,107 Z',
        apicalCenter: { x: 52, y: 11 },
        crownCenterY: 96,
        crownWidth: 32,
      };

    case 'CANINE':
      return {
        family,
        persianName,
        // Thickest, longest canine root with sharp apical tapering
        rootPath:
          'M 36.5,69 C 35.5,45 40,16 49,4.5 C 50.5,3 52.5,5 53.5,8 C 61,22 65,46 64,69 Z',
        rootHighlightPaths: ['M 46,63 C 45,43 47.5,21 50,9'],
        // Characteristic spear-shaped crown with central sharp cusp
        crownPath:
          'M 34,69 C 31,84 31.5,104 38,116 C 43,122 47.5,127 50,127 C 52.5,127 57,122 62,116 C 68.5,104 69,84 66,69 C 58,63.5 42,63.5 34,69 Z',
        enamelHighlightPath:
          'M 37,75 C 35,89 36,104 40.5,114 C 44,118 46.5,116 47,102 C 47,87 43.5,76 37,75 Z',
        fissurePaths: ['M 50,74 L 50,118', 'M 39,114 L 50,123 L 61,114'],
        canalPaths: ['M 50,83 L 50,10'],
        pulpChamberPath: 'M 44.5,83 Q 50,70 55.5,83 Q 50,89 44.5,83 Z',
        cariesPath: 'M 53,88 C 59,86 65,91 64,98 C 63,104 57,106 53,102 Z',
        fracturePath: 'M 63,86 L 52,98 L 57,109 L 47,124',
        sealantPath: 'M 44,96 Q 50,92 56,96 Q 50,103 44,96 Z',
        tartarPath: 'M 35,71 Q 50,66 65,71 L 63.5,76 Q 50,72 36.5,76 Z',
        veneerPath:
          'M 35.5,73 C 33.5,87 34,104 39.5,115 L 50,123.5 L 60.5,115 C 66,104 66.5,87 64.5,73 Q 50,68 35.5,73 Z',
        inlayPath: 'M 44,90 Q 50,86 56,90 L 55,109 L 50,113.5 L 45,109 Z',
        apicalCenter: { x: 50, y: 6 },
        crownCenterY: 97,
        crownWidth: 36,
      };

    case 'PREMOLAR_DOUBLE':
      return {
        family,
        persianName,
        // Upper 1st Premolar: Two distinct bifurcated tapered roots
        rootPath:
          'M 32,70 C 29,50 30,22 36.5,11 C 39,8.5 42,16 44,32 C 46,44 48,50 50,50 C 52,50 54,44 56,32 C 58,16 61,8.5 63.5,11 C 70,22 71,50 68,70 Z',
        rootHighlightPaths: [
          'M 37,62 C 35,46 36,27 38.5,16',
          'M 63,62 C 65,46 64,27 61.5,16',
        ],
        furcationShadowPath: 'M 44,53 Q 50,45 56,53 L 52,65 L 48,65 Z',
        // Bicuspid crown with 2 well-defined cusps
        crownPath:
          'M 30.5,70 C 27,84 27,105 33.5,117 C 39,122 44.5,124 50,120.5 C 55.5,124 61,122 66.5,117 C 73,105 73,84 69.5,70 C 60,64.5 40,64.5 30.5,70 Z',
        enamelHighlightPath:
          'M 34.5,77 C 32,89 33,104 37.5,114 C 41,117 44.5,114 44.5,101 C 44.5,88 41,78 34.5,77 Z',
        fissurePaths: ['M 37,112 Q 50,106 63,112', 'M 50,86 L 50,117'],
        canalPaths: [
          'M 45,84 C 42,60 39,34 38,16',
          'M 55,84 C 58,60 61,34 62,16',
        ],
        pulpChamberPath: 'M 41.5,84 Q 50,71 58.5,84 Q 50,91 41.5,84 Z',
        cariesPath: 'M 43,91 C 48,87 56,89 57,97 C 58,104 51,108 44,104 Z',
        fracturePath: 'M 34,87 L 48,99 L 44,109 L 58,120',
        sealantPath: 'M 39,99 Q 50,93 61,99 Q 50,107 39,99 Z',
        tartarPath: 'M 32,72 Q 50,67 68,72 L 66,77 Q 50,73 34,77 Z',
        veneerPath:
          'M 33,74 C 30,88 30.5,104 36,115 C 43,119 57,119 64,115 C 69.5,104 70,88 67,74 Q 50,69 33,74 Z',
        inlayPath: 'M 40,88 Q 50,83 60,88 L 59,107 Q 50,113 41,107 Z',
        apicalCenter: { x: 38, y: 12 },
        crownCenterY: 96,
        crownWidth: 42,
      };

    case 'PREMOLAR_SINGLE':
      return {
        family,
        persianName,
        // Single tapered root with gentle cervical flare
        rootPath:
          'M 36.5,70 C 35.5,48 39.5,23 48.5,10 C 50.5,8 52.5,10 54,13.5 C 61,27 64.5,49 63.5,70 Z',
        rootHighlightPaths: ['M 45,64 C 45,46 47,27 50.5,14'],
        crownPath:
          'M 31.5,70 C 28,84 28,106 34.5,117.5 C 40,122.5 45,123.5 50,120 C 55,123.5 60,122.5 65.5,117.5 C 72,106 72,84 68.5,70 C 59,64.5 41,64.5 31.5,70 Z',
        enamelHighlightPath:
          'M 35.5,77 C 33,89 34,104 38.5,114 C 42,117 44.5,113 44.5,100 C 44.5,87 41,78 35.5,77 Z',
        fissurePaths: ['M 38,112 Q 50,107 62,112', 'M 50,88 L 50,117'],
        canalPaths: ['M 50,85 L 50,16'],
        pulpChamberPath: 'M 42.5,85 Q 50,72 57.5,85 Q 50,91 42.5,85 Z',
        cariesPath: 'M 44,92 C 49,88 56,91 56,98 C 56,105 49,108 44,104 Z',
        fracturePath: 'M 64,86 L 52,98 L 57,108 L 46,121',
        sealantPath: 'M 40,100 Q 50,94 60,100 Q 50,108 40,100 Z',
        tartarPath: 'M 33,72 Q 50,67 67,72 L 65,77 Q 50,73 35,77 Z',
        veneerPath:
          'M 34,74 C 31,88 31.5,105 37,115 C 44,119 56,119 63,115 C 68.5,105 69,88 66,74 Q 50,69 34,74 Z',
        inlayPath: 'M 41,89 Q 50,84 59,89 L 58,107 Q 50,113 42,107 Z',
        apicalCenter: { x: 50.5, y: 10 },
        crownCenterY: 96,
        crownWidth: 40,
      };

    case 'MOLAR_THREE_ROOT':
      return {
        family,
        persianName,
        // Upper Molar: 3 distinct anatomically curved flared roots
        // Mesiobuccal root (left), Palatal root (center/long), Distobuccal root (right)
        rootPath:
          'M 24,71 C 18,50 17,23 25,11 C 28.5,8 33,18 36,36 C 38,44 40,48 42,48 C 43.5,48 44.5,22 49.5,8.5 C 51,6 53,8.5 54.5,13 C 57.5,27 58.5,48 60.5,48 C 62,48 64,44 66,36 C 69,18 73.5,8 77,11 C 85,23 84,50 76,71 Z',
        rootHighlightPaths: [
          'M 28,63 C 24,46 24,28 27.5,16',
          'M 50,60 L 50,14',
          'M 72,63 C 76,46 76,28 72.5,16',
        ],
        furcationShadowPath: 'M 38,51 Q 50,43 62,51 L 58,66 L 42,66 Z',
        // Broad multicusped occlusal crown (4 cusps: MB, DB, ML, DL)
        crownPath:
          'M 22,71 C 17,86 18,108 26,118.5 C 33,123.5 41,123.5 47.5,119.5 C 50,117.5 51,117.5 53.5,119.5 C 60,123.5 68,123.5 75,118.5 C 83,108 84,86 78,71 C 65,65.5 35,65.5 22,71 Z',
        enamelHighlightPath:
          'M 27,78 C 23,90 24,106 30,114 C 35,117 38,113 39,100 C 39,88 35,79 27,78 Z',
        fissurePaths: [
          'M 30,108 Q 50,101 70,108',
          'M 50,82 L 50,116',
          'M 38,96 L 62,96',
        ],
        canalPaths: [
          'M 40,83 C 34,61 29,36 28,16',
          'M 50,83 L 50,13',
          'M 60,83 C 66,61 71,36 72,16',
        ],
        pulpChamberPath: 'M 35,85 Q 50,70 65,85 Q 50,93 35,85 Z',
        cariesPath: 'M 39,91 C 47,85 58,88 60,97 C 61,105 51,109 43,105 Z',
        fracturePath: 'M 28,84 L 45,98 L 39,109 L 55,121',
        sealantPath: 'M 35,97 Q 50,89 65,97 Q 50,108 35,97 Z',
        tartarPath: 'M 24,73 Q 50,67 76,73 L 73,78 Q 50,73 27,78 Z',
        veneerPath:
          'M 25,75 C 21,88 22,105 29,115 C 38,120 62,120 71,115 C 78,105 79,88 75,75 Q 50,69 25,75 Z',
        inlayPath: 'M 37,88 Q 50,82 63,88 L 61,108 Q 50,115 39,108 Z',
        apicalCenter: { x: 50, y: 10 },
        crownCenterY: 96,
        crownWidth: 58,
      };

    case 'MOLAR_TWO_ROOT':
    default:
      return {
        family,
        persianName,
        // Lower Molar: 2 robust divergent roots (Mesial and Distal) with wide furcation cleft
        rootPath:
          'M 25,71 C 19,50 18,22 27,11 C 32,8 37,21 42,40 C 45,50 48,54 50,54 C 52,54 55,50 58,40 C 63,21 68,8 73,11 C 82,22 81,50 75,71 Z',
        rootHighlightPaths: [
          'M 30,63 C 26,46 26,27 29.5,15',
          'M 70,63 C 74,46 74,27 70.5,15',
        ],
        furcationShadowPath: 'M 42,54 Q 50,47 58,54 L 54,66 L 46,66 Z',
        crownPath:
          'M 23,71 C 18,86 19,108 27,118.5 C 34,123.5 42,123.5 48.5,119.5 C 50,118 51,118 52.5,119.5 C 59,123.5 67,123.5 74,118.5 C 82,108 83,86 77,71 C 64,65.5 36,65.5 23,71 Z',
        enamelHighlightPath:
          'M 28,78 C 24,90 25,106 31,114 C 36,117 39,113 40,100 C 40,88 36,79 28,78 Z',
        fissurePaths: [
          'M 31,108 Q 50,102 69,108',
          'M 50,83 L 50,116',
          'M 39,96 L 61,96',
        ],
        canalPaths: [
          'M 42,84 C 37,61 32,36 31,16',
          'M 58,84 C 63,61 68,36 69,16',
        ],
        pulpChamberPath: 'M 36,85 Q 50,71 64,85 Q 50,93 36,85 Z',
        cariesPath: 'M 40,92 C 48,86 58,89 59,97 C 60,105 51,109 43,105 Z',
        fracturePath: 'M 72,84 L 55,98 L 60,109 L 45,121',
        sealantPath: 'M 36,97 Q 50,90 64,97 Q 50,108 36,97 Z',
        tartarPath: 'M 25,73 Q 50,67 75,73 L 72,78 Q 50,73 28,78 Z',
        veneerPath:
          'M 26,75 C 22,88 23,105 30,115 C 39,120 61,120 70,115 C 77,105 78,88 74,75 Q 50,69 26,75 Z',
        inlayPath: 'M 38,89 Q 50,83 62,89 L 60,108 Q 50,114 40,108 Z',
        apicalCenter: { x: 30, y: 12 },
        crownCenterY: 96,
        crownWidth: 56,
      };
  }
}
