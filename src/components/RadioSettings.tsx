import type { RadioConfiguration } from '../planning/useRadioConfiguration'
import DsnModifierControls, { OpmDsnControl } from './DsnModifierControls'
import KerbalismDampingControls from './KerbalismDampingControls'
import KerbalismRateControls from './KerbalismRateControls'

interface Props {
  configuration: RadioConfiguration
  networkStyle?: boolean
}

export function DsnSettings({ configuration: { draft, fields, effective }, networkStyle }: Props) {
  return <>
    {effective.canExtendOpmDsn && <OpmDsnControl checked={draft.extendOpmDsn} onChange={fields.extendOpmDsn} />}
    {effective.dsnModifierActive && <DsnModifierControls value={draft.dsnModifier} onChange={fields.dsnModifier}
      pbc={effective.radioProfile.pbc === true} networkStyle={networkStyle} />}
  </>
}

export function KerbalismSettings({ configuration: { draft, fields, effective }, networkStyle }: Props) {
  return <>
    <KerbalismDampingControls mode={draft.dampingMode} customExponent={draft.customExponent}
      onModeChange={fields.dampingMode} onExponentChange={fields.customExponent} calibration={effective.calibration}
      homeOrbitRadiusM={effective.homeOrbitRadiusM} maximumDsnPowerM={effective.maximumDsnPowerM} networkStyle={networkStyle} />
    <KerbalismRateControls antennaSpeed={draft.antennaSpeed} minimumBitsPerSecond={draft.minimumBitsPerSecond}
      onSpeedChange={fields.antennaSpeed} onMinimumChange={fields.minimumBitsPerSecond} networkStyle={networkStyle} />
  </>
}
