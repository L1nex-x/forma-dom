import { memo } from 'react';
import type { DiagramKey } from '../../types/app';

interface ExerciseDiagramProps {
  kind: DiagramKey;
}

const BODY = 'var(--text-ink)';
const MUTED = 'var(--text-subtle)';
const LABEL = 'var(--text-muted)';
const ACCENT = 'var(--accent)';
const SAGE = 'var(--sage)';
const PROP_FILL = 'var(--bg-surface-raised)';
const CORE_DOT = 'var(--bg-surface)';

function renderPose(kind: DiagramKey) {
  switch (kind) {
    case 'pushup':
      return (
        <>
          <line x1="22" y1="92" x2="198" y2="92" stroke={MUTED} strokeWidth="2" />
          <circle cx="158" cy="48" r="8" fill={BODY} />
          <line
            x1="150"
            y1="53"
            x2="72"
            y2="75"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="72"
            y1="75"
            x2="36"
            y2="90"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="142"
            y1="56"
            x2="146"
            y2="90"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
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
          <text x="20" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Корпус прямой · локти ~45°
          </text>
        </>
      );

    case 'decline-pushup':
      return (
        <>
          <line x1="20" y1="94" x2="200" y2="94" stroke={MUTED} strokeWidth="2" />
          <rect
            x="24"
            y="56"
            width="42"
            height="38"
            rx="4"
            fill={PROP_FILL}
            stroke={MUTED}
            strokeWidth="1.5"
          />
          <circle cx="164" cy="64" r="8" fill={BODY} />
          <line
            x1="154"
            y1="67"
            x2="96"
            y2="58"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="96"
            y1="58"
            x2="54"
            y2="56"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="148"
            y1="68"
            x2="152"
            y2="92"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line x1="124" y1="32" x2="124" y2="54" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="124,26 119,35 129,35" fill={SAGE} />
          <text x="72" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Ноги на диване · верх груди
          </text>
        </>
      );

    case 'narrow-pushup':
      return (
        <>
          <line x1="22" y1="92" x2="198" y2="92" stroke={MUTED} strokeWidth="2" />
          <circle cx="158" cy="52" r="8" fill={BODY} />
          <line
            x1="149"
            y1="56"
            x2="72"
            y2="76"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="72"
            y1="76"
            x2="36"
            y2="90"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <polyline
            points="140,60 124,74 140,90"
            fill="none"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="168" y1="72" x2="168" y2="88" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="168,66 163,75 173,75" fill={SAGE} />
          <text x="20" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Локти вдоль рёбер · трицепс
          </text>
        </>
      );

    case 'pike-pushup':
      return (
        <>
          <line x1="20" y1="94" x2="200" y2="94" stroke={MUTED} strokeWidth="2" />
          <circle cx="146" cy="70" r="7.5" fill={BODY} />
          <polyline
            points="66,92 104,34 140,64"
            fill="none"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="138"
            y1="66"
            x2="154"
            y2="92"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line x1="170" y1="54" x2="170" y2="82" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="170,88 165,79 175,79" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Таз вверх · макушка вперёд
          </text>
        </>
      );

    case 'floor-fly':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={MUTED} strokeWidth="2" />
          <circle cx="110" cy="76" r="8" fill={BODY} />
          <line
            x1="76"
            y1="84"
            x2="144"
            y2="84"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="126,82 152,66 144,44"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="136" y="38" width="16" height="8" rx="3" fill={ACCENT} />
          <path d="M 164 68 A 34 34 0 0 0 130 34" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="124,34 133,30 133,39" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Мягкий локоть · дуга к центру
          </text>
        </>
      );

    case 'barbell-row':
      return (
        <>
          <line x1="22" y1="96" x2="198" y2="96" stroke={MUTED} strokeWidth="2" />
          <circle cx="144" cy="34" r="8" fill={BODY} />
          <line
            x1="136"
            y1="40"
            x2="94"
            y2="58"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="94,58 102,77 94,95"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="128,44 114,56 126,72"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="126" cy="74" r="9" fill={ACCENT} />
          <circle cx="126" cy="74" r="3.5" fill={CORE_DOT} />
          <line x1="146" y1="76" x2="132" y2="56" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="129,51 129,61 138,56" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Наклон ~45° · тяга к поясу
          </text>
        </>
      );

    case 'overhead-press':
      return (
        <>
          <line x1="22" y1="98" x2="198" y2="98" stroke={MUTED} strokeWidth="2" />
          <circle cx="110" cy="40" r="7.5" fill={BODY} />
          <line
            x1="110"
            y1="48"
            x2="110"
            y2="73"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="73"
            x2="100"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="73"
            x2="120"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="94"
            y1="50"
            x2="88"
            y2="22"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="126"
            y1="50"
            x2="132"
            y2="22"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="72"
            y1="22"
            x2="148"
            y2="22"
            stroke={ACCENT}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="66" y="13" width="8" height="18" rx="2" fill={ACCENT} />
          <rect x="146" y="13" width="8" height="18" rx="2" fill={ACCENT} />
          <line x1="168" y1="44" x2="168" y2="22" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="168,16 163,25 173,25" fill={SAGE} />
          <text x="16" y="88" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Пресс сжат
          </text>
        </>
      );

    case 'bicep-curl':
    case 'hammer-curl':
      return (
        <>
          <line x1="22" y1="98" x2="198" y2="98" stroke={MUTED} strokeWidth="2" />
          <circle cx="104" cy="28" r="8" fill={BODY} />
          <line
            x1="104"
            y1="36"
            x2="104"
            y2="68"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="104"
            y1="68"
            x2="98"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="104"
            y1="68"
            x2="112"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <polyline
            points="106,42 108,60 132,48"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {kind === 'hammer-curl' ? (
            <rect x="130" y="39" width="9" height="16" rx="3" fill={ACCENT} />
          ) : (
            <circle cx="135" cy="46" r="7.5" fill={ACCENT} />
          )}
          <path d="M 136 68 A 22 22 0 0 0 144 48" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="145,42 139,50 149,51" fill={SAGE} />
          <text x="16" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            {kind === 'hammer-curl' ? 'Хват «молот» · без рывка' : 'Локти прижаты к бокам'}
          </text>
        </>
      );

    case 'bulgarian-split':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <rect
            x="26"
            y="64"
            width="38"
            height="32"
            rx="4"
            fill={PROP_FILL}
            stroke={MUTED}
            strokeWidth="1.5"
          />
          <circle cx="122" cy="28" r="8" fill={BODY} />
          <line
            x1="120"
            y1="36"
            x2="112"
            y2="62"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="112,62 142,66 140,95"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="112,62 84,78 58,64"
            fill="none"
            stroke={MUTED}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="118"
            y1="42"
            x2="120"
            y2="68"
            stroke={BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="112" y="67" width="16" height="8" rx="3" fill={ACCENT} />
          <line x1="168" y1="42" x2="168" y2="68" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="168,36 163,45 173,45" fill={SAGE} />
          <polygon points="168,74 163,65 173,65" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Опора на переднюю пятку
          </text>
        </>
      );

    case 'front-squat':
    case 'sumo-squat':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <circle cx="122" cy="36" r="8" fill={BODY} />
          <line
            x1="118"
            y1="44"
            x2="96"
            y2="68"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="96,68 128,70 118,95"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {kind === 'sumo-squat' ? (
            <>
              <line
                x1="114"
                y1="48"
                x2="112"
                y2="78"
                stroke={BODY}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <circle cx="112" cy="80" r="8" fill={ACCENT} />
              <circle cx="112" cy="80" r="3" fill={CORE_DOT} />
            </>
          ) : (
            <>
              <line
                x1="116"
                y1="48"
                x2="132"
                y2="48"
                stroke={BODY}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <circle cx="132" cy="46" r="8.5" fill={ACCENT} />
              <circle cx="132" cy="46" r="3" fill={CORE_DOT} />
            </>
          )}
          <line x1="164" y1="34" x2="164" y2="66" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="164,72 159,63 169,63" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            {kind === 'sumo-squat' ? 'Широкая стойка · носки 45°' : '3 сек вниз · пятки на полу'}
          </text>
        </>
      );

    case 'wall-sit':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <line x1="74" y1="16" x2="74" y2="96" stroke={MUTED} strokeWidth="3" />
          <circle cx="84" cy="34" r="7.5" fill={BODY} />
          <line
            x1="84"
            y1="42"
            x2="84"
            y2="68"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="84,68 122,68 122,95"
            fill="none"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="132" y="54" fill={SAGE} fontSize="11" fontFamily="var(--font-sans)">
            90°
          </text>
          <text x="90" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Спина у стены · статика
          </text>
        </>
      );

    case 'rdl':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <circle cx="152" cy="42" r="8" fill={BODY} />
          <line
            x1="143"
            y1="45"
            x2="88"
            y2="54"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="88,54 102,75 98,95"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="130"
            y1="48"
            x2="116"
            y2="78"
            stroke={BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="116" cy="80" r="8.5" fill={ACCENT} />
          <circle cx="116" cy="80" r="3" fill={CORE_DOT} />
          <line x1="80" y1="54" x2="54" y2="54" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="48,54 57,49 57,59" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Таз назад · спина прямая
          </text>
        </>
      );

    case 'calf-raise':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <line x1="56" y1="18" x2="56" y2="96" stroke={MUTED} strokeWidth="3" />
          <circle cx="104" cy="24" r="7.5" fill={BODY} />
          <line
            x1="104"
            y1="32"
            x2="104"
            y2="62"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="102"
            y1="40"
            x2="58"
            y2="40"
            stroke={BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <line
            x1="108"
            y1="40"
            x2="120"
            y2="64"
            stroke={BODY}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="113" y="64" width="15" height="7" rx="3" fill={ACCENT} />
          <polyline
            points="104,62 104,88 112,95"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line x1="150" y1="86" x2="150" y2="64" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="150,58 145,67 155,67" fill={SAGE} />
          <text x="132" y="34" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Пауза 1с
          </text>
        </>
      );

    case 'plank':
    case 'side-plank':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={MUTED} strokeWidth="2" />
          <circle cx="164" cy="58" r="8" fill={BODY} />
          <line
            x1="154"
            y1="62"
            x2="46"
            y2="76"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="46"
            y1="76"
            x2="40"
            y2="88"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <polyline
            points="146,64 146,88 164,88"
            fill="none"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {kind === 'side-plank' && (
            <line
              x1="142"
              y1="62"
              x2="142"
              y2="34"
              stroke={SAGE}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          )}
          <line
            x1="44"
            y1="52"
            x2="154"
            y2="42"
            stroke={SAGE}
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text x="20" y="24" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            {kind === 'side-plank' ? 'Боковая линия · таз вверх' : 'Прямая линия · ровное дыхание'}
          </text>
        </>
      );

    case 'floor-press':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={MUTED} strokeWidth="2" />
          <circle cx="54" cy="80" r="7.5" fill={BODY} />
          <line
            x1="62"
            y1="84"
            x2="122"
            y2="84"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="122,84 146,62 162,88"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="88"
            y1="82"
            x2="88"
            y2="42"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="88" cy="38" r="9.5" fill={ACCENT} />
          <circle cx="88" cy="38" r="3.5" fill={CORE_DOT} />
          <line x1="112" y1="56" x2="112" y2="34" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="112,28 107,37 117,37" fill={SAGE} />
          <text x="18" y="20" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Локти коснулись пола → пауза 1с
          </text>
        </>
      );

    case 'one-arm-row':
    case 'rear-delt-fly':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <rect
            x="148"
            y="56"
            width="44"
            height="40"
            rx="4"
            fill={PROP_FILL}
            stroke={MUTED}
            strokeWidth="1.5"
          />
          <circle cx="144" cy="36" r="7.5" fill={BODY} />
          <line
            x1="136"
            y1="42"
            x2="84"
            y2="50"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="132"
            y1="44"
            x2="156"
            y2="56"
            stroke={MUTED}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <line
            x1="84"
            y1="50"
            x2="72"
            y2="94"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <polyline
            points={kind === 'rear-delt-fly' ? '122,45 104,60 92,46' : '122,45 104,54 114,74'}
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect
            x={kind === 'rear-delt-fly' ? 80 : 105}
            y={kind === 'rear-delt-fly' ? 40 : 73}
            width="18"
            height="8"
            rx="3"
            fill={ACCENT}
          />
          <line x1="94" y1="74" x2="94" y2="54" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="94,48 89,57 99,57" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            {kind === 'rear-delt-fly'
              ? 'Отведение в сторону · задн. дельта'
              : 'Локоть к поясу · пауза 1с'}
          </text>
        </>
      );

    case 'lateral-raise':
      return (
        <>
          <line x1="20" y1="98" x2="200" y2="98" stroke={MUTED} strokeWidth="2" />
          <circle cx="100" cy="28" r="7.5" fill={BODY} />
          <line
            x1="100"
            y1="36"
            x2="100"
            y2="68"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="100"
            y1="68"
            x2="90"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="100"
            y1="68"
            x2="110"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <polyline
            points="102,42 128,44 152,42"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="150" y="38" width="15" height="8" rx="3" fill={ACCENT} />
          <path d="M 148 70 A 38 38 0 0 0 156 50" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="157,45 151,53 161,54" fill={SAGE} />
          <text x="16" y="20" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            До уровня плеча · без рывка
          </text>
        </>
      );

    case 'french-press':
      return (
        <>
          <line x1="20" y1="98" x2="200" y2="98" stroke={MUTED} strokeWidth="2" />
          <circle cx="110" cy="40" r="7.5" fill={BODY} />
          <line
            x1="110"
            y1="48"
            x2="110"
            y2="76"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="76"
            x2="102"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="76"
            x2="118"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <polyline
            points="110,50 114,22 92,34"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="82" y="32" width="14" height="10" rx="3" fill={ACCENT} />
          <path d="M 88 26 A 18 18 0 0 1 112 14" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="116,14 107,10 108,19" fill={SAGE} />
          <text x="16" y="20" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Локти зафиксированы
          </text>
        </>
      );

    case 'reverse-lunge':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <circle cx="114" cy="28" r="8" fill={BODY} />
          <line
            x1="114"
            y1="36"
            x2="110"
            y2="62"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="122" cy="44" r="8" fill={ACCENT} />
          <circle cx="122" cy="44" r="3" fill={CORE_DOT} />
          <polyline
            points="110,62 140,66 138,95"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="110,62 84,82 62,92"
            fill="none"
            stroke={MUTED}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="162" y1="42" x2="162" y2="66" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="162,36 157,45 167,45" fill={SAGE} />
          <text x="16" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Шаг назад мягко · спина прямо
          </text>
        </>
      );

    case 'glute-bridge':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={MUTED} strokeWidth="2" />
          <circle cx="48" cy="80" r="7.5" fill={BODY} />
          <line
            x1="58"
            y1="84"
            x2="116"
            y2="58"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="116,58 148,58 156,88"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="112" cy="54" r="9" fill={ACCENT} />
          <circle cx="112" cy="54" r="3.5" fill={CORE_DOT} />
          <line x1="112" y1="38" x2="112" y2="20" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="112,14 107,23 117,23" fill={SAGE} />
          <text x="16" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Пауза 1с · сжать ягодицы
          </text>
        </>
      );

    case 'leg-raise':
    case 'dead-bug':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={MUTED} strokeWidth="2" />
          <circle cx="52" cy="80" r="7.5" fill={BODY} />
          <line
            x1="60"
            y1="84"
            x2="114"
            y2="84"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="114"
            y1="84"
            x2="120"
            y2="38"
            stroke={ACCENT}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {kind === 'dead-bug' && (
            <line
              x1="72"
              y1="82"
              x2="72"
              y2="46"
              stroke={SAGE}
              strokeWidth="4"
              strokeLinecap="round"
            />
          )}
          <path d="M 156 76 A 40 40 0 0 0 130 42" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="126,38 131,47 137,40" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Поясница плотно прижата к полу
          </text>
        </>
      );

    case 'crunches':
      return (
        <>
          <line x1="20" y1="90" x2="200" y2="90" stroke={MUTED} strokeWidth="2" />
          <circle cx="70" cy="58" r="7.5" fill={BODY} />
          <path
            d="M 76 66 Q 94 84 118 84"
            fill="none"
            stroke={ACCENT}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="118,84 146,58 164,88"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M 52 72 A 24 24 0 0 1 68 44" fill="none" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="73,42 64,40 67,49" fill={SAGE} />
          <text x="16" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Отрывай лопатки · не тяни шею
          </text>
        </>
      );

    case 'superman':
      return (
        <>
          <line x1="20" y1="88" x2="200" y2="88" stroke={MUTED} strokeWidth="2" />
          <circle cx="152" cy="64" r="7" fill={BODY} />
          <path
            d="M 48 66 Q 106 88 148 70"
            fill="none"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="152"
            y1="68"
            x2="178"
            y2="56"
            stroke={ACCENT}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line x1="176" y1="42" x2="176" y2="26" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="176,20 171,29 181,29" fill={SAGE} />
          <text x="18" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Плавный подъём · взгляд в пол
          </text>
        </>
      );

    case 'upright-row':
      return (
        <>
          <line x1="20" y1="98" x2="200" y2="98" stroke={MUTED} strokeWidth="2" />
          <circle cx="110" cy="24" r="7.5" fill={BODY} />
          <line
            x1="110"
            y1="32"
            x2="110"
            y2="68"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="68"
            x2="98"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            x1="110"
            y1="68"
            x2="122"
            y2="96"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <polyline
            points="104,38 80,34 88,48"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <polyline
            points="116,38 140,34 132,48"
            fill="none"
            stroke={BODY}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="78"
            y1="48"
            x2="142"
            y2="48"
            stroke={ACCENT}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line x1="164" y1="60" x2="164" y2="38" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="164,32 159,41 169,41" fill={SAGE} />
          <text x="16" y="20" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Широкий хват · локти вверх
          </text>
        </>
      );

    case 'bench-dip':
      return (
        <>
          <line x1="20" y1="96" x2="200" y2="96" stroke={MUTED} strokeWidth="2" />
          <rect
            x="24"
            y="54"
            width="44"
            height="42"
            rx="4"
            fill={PROP_FILL}
            stroke={MUTED}
            strokeWidth="1.5"
          />
          <circle cx="96" cy="40" r="7.5" fill={BODY} />
          <line
            x1="94"
            y1="48"
            x2="94"
            y2="74"
            stroke={BODY}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polyline
            points="94,74 134,76 150,94"
            fill="none"
            stroke={BODY}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="92,50 74,64 66,54"
            fill="none"
            stroke={ACCENT}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="126" y1="42" x2="126" y2="66" stroke={SAGE} strokeWidth="2.5" />
          <polygon points="126,36 121,45 131,45" fill={SAGE} />
          <text x="72" y="22" fill={LABEL} fontSize="10" fontFamily="var(--font-sans)">
            Спина близко к опоре · ~90°
          </text>
        </>
      );
  }
}

export const ExerciseDiagram = memo(function ExerciseDiagram({ kind }: ExerciseDiagramProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-canvas p-2">
      <svg
        viewBox="0 0 220 108"
        className="h-28 w-full"
        role="img"
        aria-label="Схема техники выполнения упражнения"
      >
        {renderPose(kind)}
      </svg>
    </div>
  );
});
