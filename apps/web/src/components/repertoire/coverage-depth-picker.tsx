import { COVERAGE_PRESETS } from '@chessbook/domain/settings/coverage-threshold';
import { RadioList, type RadioOption } from '../ui/radio-list';

const PRESET_NOTES: Record<number, string> = {
  150: 'The common lines. A solid start for most club players.',
  200: 'Adds the side lines you will meet every few weeks.',
  300: 'Ready for the sidelines strong opponents choose.',
  400: 'Very few surprises left, a lot more to learn.',
  600: 'Deep preparation for serious competitors.',
  1000: 'Practically everything. Expect a very large repertoire.',
};

const GLOBAL = 'global';
const CUSTOM = 'custom';

export interface CoverageDepthPickerProps {
  /** current threshold; undefined = following the global setting */
  readonly value: number | undefined;
  readonly onChange: (threshold: number | undefined) => void;
  /** offer "Use my global setting" with this threshold */
  readonly globalThreshold?: number;
}

/**
 * Radio list of the coverage presets ("Cover positions seen in 1 in N games").
 *
 * @example <CoverageDepthPicker value={settings.coverageThreshold} onChange={(t) => t && update.mutate({ coverageThreshold: t })} />
 */
export function CoverageDepthPicker({ value, onChange, globalThreshold }: CoverageDepthPickerProps) {
  const selectedOneIn = value === undefined ? undefined : Math.round(1 / value);
  const isPreset = COVERAGE_PRESETS.some((preset) => preset.oneIn === selectedOneIn);
  const options: RadioOption<string>[] = [
    ...(globalThreshold !== undefined
      ? [
          {
            id: GLOBAL,
            title: 'Use my global setting',
            detail: `1 in ${Math.round(1 / globalThreshold)} games`,
            note: 'Follows the coverage depth in Settings.',
          },
        ]
      : []),
    ...COVERAGE_PRESETS.map((preset) => ({
      id: String(preset.oneIn),
      title: preset.name,
      detail: `1 in ${preset.oneIn} games`,
      note: PRESET_NOTES[preset.oneIn],
    })),
    ...(selectedOneIn !== undefined && !isPreset
      ? [{ id: CUSTOM, title: 'Custom', detail: `1 in ${selectedOneIn} games` }]
      : []),
  ];
  const selected = selectedOneIn === undefined ? GLOBAL : isPreset ? String(selectedOneIn) : CUSTOM;
  return (
    <RadioList
      label="Coverage depth"
      options={options}
      value={selected}
      onChange={(id) => {
        if (id === CUSTOM) return;
        onChange(id === GLOBAL ? undefined : 1 / Number(id));
      }}
    />
  );
}
