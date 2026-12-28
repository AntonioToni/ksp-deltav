// Generate declarations only. Both releases scan these with their own real
// service scanner and serialize their own catalogs. No private inputs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const cwd = new URL('.', import.meta.url)
mkdirSync(new URL('obj/', cwd), { recursive: true })
for (const protocol of [2, 3]) {
  for (const variant of ['limit', 'signature', 'large', ...(protocol === 3 ? ['mods'] : [])]) {
    const optional = variant === 'mods'
    // The pinned core + SpaceCenter fixture advertises 3 services.
    const panels = variant === 'limit' ? 62 : 12
    const total = ['large', 'mods'].includes(variant) ? 3412 - (protocol === 2 ? 259 : 263) : panels
    let source = 'using KRPC.Service.Attributes;\n'
    if (optional) source += `
public sealed class SyntheticLens : KRPC.Mods.ModAPI {
    public SyntheticLens() : base("SyntheticLens", "SyntheticLens") {}
    protected override void Bind(KRPC.Mods.ModBinder mod) {}
}
`
    let index = 0
    function member(kind, declaration) {
      const requirement = optional && index < 927 ? '[KRPCRequiresMod(typeof(SyntheticLens))]' : ''
      index++
      return `    ${requirement}[KRPC${kind}] public ${declaration} => throw new InvalidOperationException();\n`
    }
    for (let i = 0; i < panels; i++) {
      if (i === 0 && total > panels) {
        source += '[KRPCClass(Service = "SyntheticPanel0")] public class SyntheticInstrument {\n'
        source += member('Method', 'double ReadSyntheticChannel()')
        source += member('Property', 'double SyntheticGain') + '}\n'
      }
      source += `[KRPCService] public static class SyntheticPanel${i} {\n`
      source += member('Property', 'static double SyntheticOffset')
      while (index < Math.floor((i + 1) * total / panels)) {
        source += member('Procedure', `static double ReadSyntheticInstrumentCalibrationSample${index}(
          double simulationTime, double channelFrequency, double referenceTemperature,
          double sensorAzimuth, double sensorElevation, double integrationInterval)`)
      }
      source += '}\n'
    }
    const name = `${variant}-p${protocol}`
    writeFileSync(new URL('obj/' + name + '.g.cs', cwd), source)
    execFileSync('dotnet', ['build', 'Stock.csproj', '-p:Protocol=' + protocol, '-p:Metadata=' + variant,
      '-o', 'bin/' + name], { cwd, stdio: 'inherit' })
  }
}
