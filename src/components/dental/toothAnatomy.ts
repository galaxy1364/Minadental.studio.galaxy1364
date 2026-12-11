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
  rootPath: string;
  canalPaths: string[];
  pulpChamberPath: string;
  crownCenterY: number;
  crownWidth: number;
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
 * (roots pointing UP y=8..68, crown pointing DOWN y=64..126).
 * For LOWER jaw, DentalChart vertically mirrors the tooth group cleanly around y=68.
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
        rootPath:
          'M 36,68 C 36,48 41,22 49.5,10 C 51,8 52.5,10 54,12 C 60,26 64,48 64,68 Z',
        crownPath:
          'M 32,68 C 30,82 29,106 32,120 C 38,125 62,125 68,120 C 71,106 70,82 68,68 C 60,64 40,64 32,68 Z',
        canalPaths: ['M 50,82 L 50,20'],
        pulpChamberPath: 'M 44,82 Q 50,70 56,82 Q 50,86 44,82 Z',
        crownCenterY: 96,
        crownWidth: 38,
      };

    case 'LATERAL_INCISOR':
      return {
        family,
        persianName,
        rootPath:
          'M 39,69 C 39,48 43,24 51,12 C 53,10 55,13 56,17 C 60,31 61,50 61,69 Z',
        crownPath:
          'M 35,69 C 33,83 33,105 36,118 C 42,123 58,123 64,118 C 67,105 67,83 65,69 C 58,65 42,65 35,69 Z',
        canalPaths: ['M 50,82 C 50,60 51,38 52,21'],
        pulpChamberPath: 'M 45,82 Q 50,72 55,82 Q 50,86 45,82 Z',
        crownCenterY: 96,
        crownWidth: 32,
      };

    case 'CANINE':
      return {
        family,
        persianName,
        rootPath:
          'M 36,69 C 35,45 40,18 49,6 C 50.5,4 52,6 53,9 C 60,22 65,46 64,69 Z',
        crownPath:
          'M 33,69 C 30,84 30,104 37,116 C 43,122 47,127 50,127 C 53,127 57,122 63,116 C 70,104 70,84 67,69 C 59,64 41,64 33,69 Z',
        canalPaths: ['M 50,84 L 50,15'],
        pulpChamberPath: 'M 44,84 Q 50,71 56,84 Q 50,89 44,84 Z',
        crownCenterY: 97,
        crownWidth: 36,
      };

    case 'PREMOLAR_DOUBLE':
      return {
        family,
        persianName,
        rootPath:
          'M 32,70 C 28,50 28,22 36,12 C 39,9 42,16 44,32 C 46,44 48,50 50,50 C 52,50 54,44 56,32 C 58,16 61,9 64,12 C 72,22 72,50 68,70 Z',
        crownPath:
          'M 30,70 C 26,84 26,105 33,117 C 39,122 44,124 50,120 C 56,124 61,122 67,117 C 74,105 74,84 70,70 C 60,65 40,65 30,70 Z',
        canalPaths: [
          'M 45,84 C 42,60 39,34 38,18',
          'M 55,84 C 58,60 61,34 62,18',
        ],
        pulpChamberPath: 'M 41,84 Q 50,72 59,84 Q 50,90 41,84 Z',
        crownCenterY: 96,
        crownWidth: 42,
      };

    case 'PREMOLAR_SINGLE':
      return {
        family,
        persianName,
        rootPath:
          'M 36,70 C 35,48 39,23 48,11 C 50,9 52,11 54,14 C 61,27 65,49 64,70 Z',
        crownPath:
          'M 31,70 C 27,84 27,106 34,117 C 40,122 45,123 50,120 C 55,123 60,122 66,117 C 73,106 73,84 69,70 C 59,65 41,65 31,70 Z',
        canalPaths: ['M 50,85 L 50,19'],
        pulpChamberPath: 'M 42,85 Q 50,73 58,85 Q 50,90 42,85 Z',
        crownCenterY: 96,
        crownWidth: 40,
      };

    case 'MOLAR_THREE_ROOT':
      return {
        family,
        persianName,
        rootPath:
          'M 23,71 C 17,50 17,22 25,13 C 29,10 33,19 36,36 C 38,44 40,48 41,48 C 43,48 44,23 49,10 C 51,7 53,10 55,14 C 58,27 59,48 61,48 C 62,48 64,44 66,36 C 69,19 73,10 77,13 C 85,22 85,50 77,71 Z',
        crownPath:
          'M 21,71 C 16,86 17,108 25,118 C 32,123 40,123 47,119 C 50,117 51,117 54,119 C 61,123 69,123 76,118 C 84,108 85,86 79,71 C 66,66 34,66 21,71 Z',
        canalPaths: [
          'M 39,83 C 33,61 28,36 27,18',
          'M 50,83 L 50,17',
          'M 61,83 C 67,61 72,36 73,18',
        ],
        pulpChamberPath: 'M 35,85 Q 50,71 65,85 Q 50,92 35,85 Z',
        crownCenterY: 96,
        crownWidth: 58,
      };

    case 'MOLAR_TWO_ROOT':
    default:
      return {
        family,
        persianName,
        rootPath:
          'M 25,71 C 19,50 18,22 27,13 C 32,10 37,22 42,41 C 45,51 48,55 50,55 C 52,55 55,51 58,41 C 63,22 68,10 73,13 C 82,22 81,50 75,71 Z',
        crownPath:
          'M 22,71 C 17,86 18,108 26,118 C 33,123 41,123 48,119 C 50,118 51,118 53,119 C 60,123 68,123 75,118 C 83,108 84,86 78,71 C 65,66 35,66 22,71 Z',
        canalPaths: [
          'M 41,84 C 36,61 31,36 30,19',
          'M 59,84 C 64,61 69,36 70,19',
        ],
        pulpChamberPath: 'M 36,85 Q 50,72 64,85 Q 50,92 36,85 Z',
        crownCenterY: 96,
        crownWidth: 56,
      };
  }
}
