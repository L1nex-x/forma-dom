import { memo } from 'react';
import type { DiagramKey } from '../types/app';

interface ExerciseDiagramProps {
  kind: DiagramKey;
}

const STROKE_BODY = '#E9E6DF';
const STROKE_MUTED = '#5C6573';
const AMBER = '#D99B3C';
const SAGE = '#5FA87D';

function renderPose(kind: DiagramKey) {
  switch (kind) {
    case 'pushup':
      return (
        <>
          <line x1="22" y1="92" x2="198" y2="92" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Тело в упоре лёжа */}
          <circle cx="158" cy="48" r="8" fill={STROKE_BODY} />
          <line
            x1="150"
            y1="53"
            x2="72"
            y2="75"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="72"
            y1="75"
            x2="36"
            y2="90"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Руки */}
          <line
            x1="142"
            y1="56"
            x2="146"
            y2="90"
            stroke={AMBER}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Вектор движения */}
          <line
            x1="112"
            y1="30"
            x2="112"
            y2="54"
            stroke={SAGE}
            strokeWidth="2.5"
            strokeDasharray="3 3"
          />
          <polygon points="112,24 107,33 117,33" fill={SAGE} />
          <polygon points="112,58 107,49 117,49" fill={SAGE} />
          <text x="26" y="24" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Корпус прямой · локти ~45°
          </text>
        </>
      );

    case 'decline-pushup':
      return (
        <>
          <line x1="20" y1="94" x2="200" y2="94" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Диван слева */}
          <rect
            x="24"
            y="56"
            width="42"
            height="38"
            rx="4"
            fill="#232830"
            stroke={STROKE_MUTED}
            strokeWidth="1.5"
          />
          {/* Тело под углом */}
          <circle cx="164" cy="64" r="8" fill={STROKE_BODY} />
          <line
            x1="154"
            y1="67"
            x2="96"
            y2="58"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="96"
            y1="58"
            x2="54"
            y2="56"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="148"
            y1="68"
            x2="152"
            y2="92"
            stroke={AMBER}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line x1="124" y1="32" x2="124" y2="54" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="124,26 119,35 129,35" fill={SAGE} />
          <text x="80" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Ноги на диване · верх груди
          </text>
        </>
      );

    case 'narrow-pushup':
      return (
        <>
          <line x1="22" y1="92" x2="198" y2="92" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="158" cy="52" r="8" fill={STROKE_BODY} />
          <line
            x1="149"
            y1="56"
            x2="72"
            y2="76"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="72"
            y1="76"
            x2="36"
            y2="90"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Локоть вдоль корпуса */}
          <polyline
            points="140,60 124,74 140,90"
            fill="none"
            stroke={AMBER}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="168" y1="72" x2="168" y2="88" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="168,66 163,75 173,75" fill={SAGE} />
          <text x="24" y="24" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Локти вдоль рёбер · трицепс
          </text>
        </>
      );

    case 'barbell-row':
      return (
        <>
          <line x1="22" y1="96" x2="198" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Наклон 45° */}
          <circle cx="144" cy="34" r="8" fill={STROKE_BODY} />
          <line
            x1="136"
            y1="40"
            x2="94"
            y2="58"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="94,58 102,77 94,95"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Рука тянет мини-штангу к поясу */}
          <polyline
            points="128,44 114,56 126,72"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="126" cy="74" r="9" fill={AMBER} />
          <circle cx="126" cy="74" r="3.5" fill="#181B20" />
          {/* Стрелка тяги вверх-назад */}
          <line x1="146" y1="76" x2="132" y2="56" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="129,51 129,61 138,56" fill={SAGE} />
          <text x="20" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Наклон ~45° · тяга к поясу
          </text>
        </>
      );

    case 'overhead-press':
      return (
        <>
          <line x1="22" y1="98" x2="198" y2="98" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Стоит прямо */}
          <circle cx="110" cy="40" r="7.5" fill={STROKE_BODY} />
          <line
            x1="110"
            y1="48"
            x2="110"
            y2="73"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="73"
            x2="100"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="73"
            x2="120"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Руки вверх со штангой */}
          <line
            x1="94"
            y1="50"
            x2="88"
            y2="22"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="126"
            y1="50"
            x2="132"
            y2="22"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="72"
            y1="22"
            x2="148"
            y2="22"
            stroke={AMBER}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="66" y="13" width="8" height="18" rx="2" fill={AMBER} />
          <rect x="146" y="13" width="8" height="18" rx="2" fill={AMBER} />
          {/* Стрелка */}
          <line x1="168" y1="44" x2="168" y2="22" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="168,16 163,25 173,25" fill={SAGE} />
          <text x="16" y="88" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Пресс сжат
          </text>
        </>
      );

    case 'bicep-curl':
      return (
        <>
          <line x1="22" y1="98" x2="198" y2="98" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="104" cy="28" r="8" fill={STROKE_BODY} />
          <line
            x1="104"
            y1="36"
            x2="104"
            y2="68"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="104"
            y1="68"
            x2="98"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="104"
            y1="68"
            x2="112"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Локоть прижат, предплечье сгибается вверх */}
          <polyline
            points="106,42 108,60 132,48"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="135" cy="46" r="7.5" fill={AMBER} />
          <path d="M 136 68 A 22 22 0 0 0 144 48" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="145,42 139,50 149,51" fill={SAGE} />
          <text x="16" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Локти прижаты к бокам
          </text>
        </>
      );

    case 'bulgarian-split':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Диван сзади */}
          <rect
            x="26"
            y="64"
            width="38"
            height="32"
            rx="4"
            fill="#232830"
            stroke={STROKE_MUTED}
            strokeWidth="1.5"
          />
          {/* Атлет */}
          <circle cx="122" cy="28" r="8" fill={STROKE_BODY} />
          <line
            x1="120"
            y1="36"
            x2="112"
            y2="62"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Передняя нога */}
          <polyline
            points="112,62 142,66 140,95"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Задняя нога на диване */}
          <polyline
            points="112,62 84,78 58,64"
            fill="none"
            stroke={STROKE_MUTED}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Гантель в руке */}
          <line
            x1="118"
            y1="42"
            x2="120"
            y2="68"
            stroke={STROKE_BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="112" y="67" width="16" height="8" rx="3" fill={AMBER} />
          <line x1="168" y1="42" x2="168" y2="68" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="168,36 163,45 173,45" fill={SAGE} />
          <polygon points="168,74 163,65 173,65" fill={SAGE} />
          <text x="18" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Опора на переднюю пятку
          </text>
        </>
      );

    case 'front-squat':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="122" cy="36" r="8" fill={STROKE_BODY} />
          <line
            x1="118"
            y1="44"
            x2="96"
            y2="68"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Бедро параллельно полу */}
          <polyline
            points="96,68 128,70 118,95"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Штанга у груди */}
          <line
            x1="116"
            y1="48"
            x2="132"
            y2="48"
            stroke={STROKE_BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="132" cy="46" r="8.5" fill={AMBER} />
          <circle cx="132" cy="46" r="3" fill="#181B20" />
          <line x1="164" y1="34" x2="164" y2="66" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="164,72 159,63 169,63" fill={SAGE} />
          <text x="18" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            3 сек вниз · пятки на полу
          </text>
        </>
      );

    case 'rdl':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="152" cy="42" r="8" fill={STROKE_BODY} />
          {/* Ровная спина, таз назад */}
          <line
            x1="143"
            y1="45"
            x2="88"
            y2="54"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="88,54 102,75 98,95"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Штанга вдоль голеней */}
          <line
            x1="130"
            y1="48"
            x2="116"
            y2="78"
            stroke={STROKE_BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="116" cy="80" r="8.5" fill={AMBER} />
          <circle cx="116" cy="80" r="3" fill="#181B20" />
          {/* Стрелка таза назад */}
          <line x1="80" y1="54" x2="54" y2="54" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="48,54 57,49 57,59" fill={SAGE} />
          <text x="18" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Таз назад · спина прямая
          </text>
        </>
      );

    case 'calf-raise':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Стена слева */}
          <line x1="56" y1="18" x2="56" y2="96" stroke={STROKE_MUTED} strokeWidth="3" />
          <circle cx="104" cy="24" r="7.5" fill={STROKE_BODY} />
          <line
            x1="104"
            y1="32"
            x2="104"
            y2="62"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Рука к стене, вторая с гантелью */}
          <line
            x1="102"
            y1="40"
            x2="58"
            y2="40"
            stroke={STROKE_BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <line
            x1="108"
            y1="40"
            x2="120"
            y2="64"
            stroke={STROKE_BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="113" y="64" width="15" height="7" rx="3" fill={AMBER} />
          {/* Опорная нога на носке */}
          <polyline
            points="104,62 104,88 112,95"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line x1="150" y1="86" x2="150" y2="64" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="150,58 145,67 155,67" fill={SAGE} />
          <text x="132" y="34" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Пауза 1с
          </text>
        </>
      );

    case 'plank':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="164" cy="60" r="8" fill={STROKE_BODY} />
          {/* Прямая горизонтальная линия тела */}
          <line
            x1="154"
            y1="64"
            x2="46"
            y2="76"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="46"
            y1="76"
            x2="40"
            y2="88"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Предплечье */}
          <polyline
            points="146,66 146,88 164,88"
            fill="none"
            stroke={AMBER}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Линия контроля */}
          <line
            x1="44"
            y1="54"
            x2="154"
            y2="44"
            stroke={SAGE}
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text x="26" y="26" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Прямая линия · ровное дыхание
          </text>
        </>
      );

    case 'floor-press':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Атлет лежит на полу */}
          <circle cx="54" cy="80" r="7.5" fill={STROKE_BODY} />
          <line
            x1="62"
            y1="84"
            x2="122"
            y2="84"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="122,84 146,62 162,88"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Жим вверх */}
          <line
            x1="88"
            y1="82"
            x2="88"
            y2="42"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="88" cy="38" r="9.5" fill={AMBER} />
          <circle cx="88" cy="38" r="3.5" fill="#181B20" />
          <line x1="112" y1="56" x2="112" y2="34" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="112,28 107,37 117,37" fill={SAGE} />
          <text x="20" y="20" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Локти коснулись пола → пауза 1с
          </text>
        </>
      );

    case 'one-arm-row':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Диван справа */}
          <rect
            x="148"
            y="56"
            width="44"
            height="40"
            rx="4"
            fill="#232830"
            stroke={STROKE_MUTED}
            strokeWidth="1.5"
          />
          <circle cx="144" cy="36" r="7.5" fill={STROKE_BODY} />
          <line
            x1="136"
            y1="42"
            x2="84"
            y2="50"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="132"
            y1="44"
            x2="156"
            y2="56"
            stroke={STROKE_MUTED}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <line
            x1="84"
            y1="50"
            x2="72"
            y2="94"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Рабочая рука с гантелью */}
          <polyline
            points="122,45 104,54 114,74"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="105" y="73" width="18" height="8" rx="3" fill={AMBER} />
          <line x1="94" y1="74" x2="94" y2="54" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="94,48 89,57 99,57" fill={SAGE} />
          <text x="18" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Локоть к поясу · пауза 1с
          </text>
        </>
      );

    case 'lateral-raise':
      return (
        <>
          <line x1="20" y1="98" x2="200" y2="98" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="100" cy="28" r="7.5" fill={STROKE_BODY} />
          <line
            x1="100"
            y1="36"
            x2="100"
            y2="68"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="100"
            y1="68"
            x2="90"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="100"
            y1="68"
            x2="110"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Рабочая рука в сторону до плеча */}
          <polyline
            points="102,42 128,44 152,42"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="150" y="38" width="15" height="8" rx="3" fill={AMBER} />
          <path d="M 148 70 A 38 38 0 0 0 156 50" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="157,45 151,53 161,54" fill={SAGE} />
          <text x="16" y="20" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            До уровня плеча · без рывка
          </text>
        </>
      );

    case 'french-press':
      return (
        <>
          <line x1="20" y1="98" x2="200" y2="98" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="110" cy="40" r="7.5" fill={STROKE_BODY} />
          <line
            x1="110"
            y1="48"
            x2="110"
            y2="76"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="76"
            x2="102"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="76"
            x2="118"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Руки над головой и за голову */}
          <polyline
            points="110,50 114,22 92,34"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="82" y="32" width="14" height="10" rx="3" fill={AMBER} />
          <path d="M 88 26 A 18 18 0 0 1 112 14" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="116,14 107,10 108,19" fill={SAGE} />
          <text x="16" y="20" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Локти зафиксированы
          </text>
        </>
      );

    case 'reverse-lunge':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="114" cy="28" r="8" fill={STROKE_BODY} />
          <line
            x1="114"
            y1="36"
            x2="110"
            y2="62"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="122" cy="44" r="8" fill={AMBER} />
          <circle cx="122" cy="44" r="3" fill="#181B20" />
          {/* Передняя нога 90°, задняя шаг назад */}
          <polyline
            points="110,62 140,66 138,95"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="110,62 86,86 64,92"
            fill="none"
            stroke={STROKE_MUTED}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="66" y1="68" x2="46" y2="68" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="40,68 49,63 49,73" fill={SAGE} />
          <text x="16" y="20" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Мягкий шаг назад · спина прямо
          </text>
        </>
      );

    case 'glute-bridge':
      return (
        <>
          <line x1="20" y1="92" x2="200" y2="92" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="48" cy="83" r="7" fill={STROKE_BODY} />
          {/* Лопатки на полу, таз поднят в прямую линию */}
          <line
            x1="58"
            y1="86"
            x2="120"
            y2="56"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="120,56 154,58 158,90"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Штанга на тазу */}
          <circle cx="116" cy="52" r="8.5" fill={AMBER} />
          <circle cx="116" cy="52" r="3" fill="#181B20" />
          <line x1="116" y1="84" x2="116" y2="66" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="116,60 111,69 121,69" fill={SAGE} />
          <text x="20" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Пауза 1с вверху · полотенце под гриф
          </text>
        </>
      );

    case 'leg-raise':
      return (
        <>
          <line x1="20" y1="92" x2="200" y2="92" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="48" cy="82" r="7.5" fill={STROKE_BODY} />
          <line
            x1="56"
            y1="86"
            x2="116"
            y2="86"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Ноги вверх */}
          <line
            x1="116"
            y1="86"
            x2="132"
            y2="34"
            stroke={AMBER}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="116"
            y1="86"
            x2="168"
            y2="74"
            stroke={STROKE_MUTED}
            strokeWidth="3"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
          <path d="M 164 68 A 46 46 0 0 0 140 36" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="136,33 141,42 147,35" fill={SAGE} />
          <text x="18" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Поясница прижата к полу
          </text>
        </>
      );

    case 'crunches':
      return (
        <>
          <line x1="20" y1="92" x2="200" y2="92" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="62" cy="60" r="7.5" fill={STROKE_BODY} />
          {/* Скручивание груди к тазу */}
          <path
            d="M 68 68 Q 92 86 118 86"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="118,86 144,60 164,90"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M 52 78 A 24 24 0 0 1 74 52" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="79,50 69,48 73,57" fill={SAGE} />
          <text x="18" y="22" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Отрывай лопатки · не тяни шею
          </text>
        </>
      );

    case 'upright-row':
      return (
        <>
          <line x1="20" y1="98" x2="200" y2="98" stroke={STROKE_MUTED} strokeWidth="2" />
          <circle cx="110" cy="24" r="7.5" fill={STROKE_BODY} />
          <line
            x1="110"
            y1="32"
            x2="110"
            y2="66"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="66"
            x2="100"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="66"
            x2="120"
            y2="96"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Локти вверх-в стороны */}
          <polyline
            points="108,38 82,36 90,52"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="112,38 138,36 130,52"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="78"
            y1="52"
            x2="142"
            y2="52"
            stroke={AMBER}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line x1="164" y1="64" x2="164" y2="40" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="164,34 159,43 169,43" fill={SAGE} />
          <text x="14" y="88" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Широкий хват
          </text>
        </>
      );

    case 'bench-dip':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={STROKE_MUTED} strokeWidth="2" />
          {/* Диван слева */}
          <rect
            x="24"
            y="54"
            width="44"
            height="42"
            rx="4"
            fill="#232830"
            stroke={STROKE_MUTED}
            strokeWidth="1.5"
          />
          <circle cx="96" cy="36" r="7.5" fill={STROKE_BODY} />
          <line
            x1="94"
            y1="44"
            x2="92"
            y2="70"
            stroke={STROKE_BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Руки на край дивана */}
          <polyline
            points="92,48 76,56 66,54"
            fill="none"
            stroke={AMBER}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Ноги вперёд */}
          <polyline
            points="92,70 132,74 146,94"
            fill="none"
            stroke={STROKE_BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="126" y1="36" x2="126" y2="58" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="126,30 121,39 131,39" fill={SAGE} />
          <polygon points="126,64 121,55 131,55" fill={SAGE} />
          <text x="18" y="20" fill="#9DA4B0" fontSize="10" fontFamily="monospace">
            Спина рядом с диваном · локти 90°
          </text>
        </>
      );
  }
}

export const ExerciseDiagram = memo(function ExerciseDiagram({ kind }: ExerciseDiagramProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/8 bg-[#12151A] p-2">
      <svg
        viewBox="0 0 220 108"
        className="mx-auto block h-auto w-full max-w-[300px]"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${kind}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <path
              d="M 16 0 L 0 0 0 16"
              fill="none"
              stroke="#F1EFEA"
              strokeOpacity="0.035"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="220" height="108" fill={`url(#grid-${kind})`} />
        {renderPose(kind)}
      </svg>
    </div>
  );
});
