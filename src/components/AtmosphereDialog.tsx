import { useMemo, useState } from 'react'
import {
  Box, Button, Dialog, Divider, Fade,
  DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  InputAdornment, MenuItem, Radio, RadioGroup, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material'
import { surfaces } from '../theme'
import { phoneSheet } from '../responsive'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ParaglidingRounded from '@mui/icons-material/ParaglidingRounded'
import type { PlanetPack } from '../types/planner'
import { getAtmosphericCapabilities, getDefaultAtmosphericPlan, type AtmosphericPlan } from '../utils/atmosphericAssistance'
import {
  atmosphericChoicesValid, createAtmosphericChoices, referenceLandingBudgets,
  toAtmosphericPlan, type AtmosphericChoice, type LandingMethod,
} from '../utils/atmosphericChoices'

interface AtmosphereDialogProps {
  open: boolean
  pack: PlanetPack
  plan: AtmosphericPlan
  isBuiltIn: boolean
  initialBodyId?: string | null
  onApply: (plan: AtmosphericPlan) => void
  onClose: () => void
}

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const fieldStyles = {
  minWidth: 0,
  '& .MuiInputBase-root': { fontSize: 14, minHeight: 44 },
  '& .MuiInputLabel-root': { fontSize: 12 },
  '& .MuiFormHelperText-root': { mx: 0, fontSize: 12, lineHeight: 1.5 },
} as const

const footerButton = { minHeight: 36, px: 1.5, fontSize: 14, [phoneSheet]: { minHeight: 44 } } as const
const resetButton = { ...footerButton, minWidth: 0, width: '100%', px: .75, lineHeight: 1.3, textTransform: 'none' } as const

function customValueValid(text: string): boolean {
  const value = Number(text)
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 1_000_000
}

function AtmosphereContent({ pack, plan, isBuiltIn, initialBodyId, onApply, onClose }: Omit<AtmosphereDialogProps, 'open'>) {
  const capabilities = useMemo(() => getAtmosphericCapabilities(pack), [pack])
  const defaults = useMemo(() => getDefaultAtmosphericPlan(pack, isBuiltIn), [pack, isBuiltIn])
  const defaultBodies = useMemo(() => new Set(defaults.map(option => option.bodyId)), [defaults])
  const [draft, setDraft] = useState<AtmosphericChoice[]>(() => createAtmosphericChoices(pack, plan))
  const [bodyId, setBodyId] = useState(() => capabilities.find(option => option.body.id === initialBodyId)?.body.id
    ?? defaults[0]?.bodyId ?? capabilities[0]?.body.id ?? '')
  const capability = capabilities.find(option => option.body.id === bodyId)
  const selected = draft.find(choice => choice.bodyId === bodyId)
  const budgets = useMemo(() => referenceLandingBudgets(pack, bodyId), [pack, bodyId])
  const referenceCost = budgets.length === 1 ? `${format.format(budgets[0]!)} m/s`
    : budgets.length > 1 ? `${format.format(budgets[0]!)}–${format.format(budgets.at(-1)!)} m/s` : null
  const invalidChoices = draft.filter(choice => choice.landingMethod === 'custom' && !customValueValid(choice.customLandingText))
  const valid = atmosphericChoicesValid(draft)
  const invalidElsewhere = invalidChoices.find(choice => choice.bodyId !== bodyId)
  const invalidBodyName = capabilities.find(option => option.body.id === invalidElsewhere?.bodyId)?.body.name
  const selectedInvalid = selected?.landingMethod === 'custom' && !customValueValid(selected.customLandingText)
  const referenceActionDescription = 'Use reference budgets and turn off capture for all eligible bodies.'
  const defaultsActionDescription = 'Restore this pack’s defaults for all eligible bodies.'
  const applyActionDescription = 'Save staged landing and capture changes.'

  function update(changes: Partial<Omit<AtmosphericChoice, 'bodyId'>>) {
    setDraft(choices => choices.map(choice => choice.bodyId === bodyId ? { ...choice, ...changes } : choice))
  }

  function summary(choice: AtmosphericChoice | undefined): string {
    if (!choice) return 'Map budget'
    const landing = choice.landingMethod === 'atmospheric' ? defaultBodies.has(choice.bodyId) && !choice.capture ? 'Default · 0 m/s' : 'Atmospheric · 0 m/s'
      : choice.landingMethod === 'custom' ? customValueValid(choice.customLandingText) ? `Powered · ${format.format(Number(choice.customLandingText))} m/s` : 'Check value'
        : 'Map budget'
    const supportsLanding = capabilities.find(option => option.body.id === choice.bodyId)?.landing
    return supportsLanding ? `${landing}${choice.capture ? ' · Capture on' : ''}` : choice.capture ? 'Capture on' : 'Capture off'
  }

  const methods: { value: LandingMethod; label: string; budget: string | null }[] = [
    { value: 'atmospheric', label: 'Atmospheric landing', budget: '0 m/s' },
    { value: 'custom', label: 'Powered landing', budget: 'Custom Delta-V' },
    { value: 'reference', label: 'Reference map budget', budget: referenceCost },
  ]

  return <>
    <DialogTitle id="atmosphere-title-row" aria-labelledby="atmosphere-heading" sx={{ px: 2, py: 1, display: 'flex', alignItems: 'center', gap: .75, fontSize: { xs: 18, sm: 20 }, lineHeight: 1.4, flexShrink: 0 }}>
      <ParaglidingRounded sx={{ fontSize: 21, color: 'primary.main' }} />
      <Box id="atmosphere-heading" component="span" sx={{ flex: 1, minWidth: 0 }}>Landing &amp; Capture</Box>
      <IconButton size="small" aria-label="Close landing and capture" onClick={onClose} sx={{ minWidth: 36, minHeight: 36, [phoneSheet]: { minWidth: 44, minHeight: 44 } }}><CloseRounded sx={{ fontSize: 19 }} /></IconButton>
    </DialogTitle>
    <DialogContent sx={{ px: 2, pt: '12px !important', pb: 2, minWidth: 0, minHeight: 0 }}>
      {capabilities.length === 0 ? <Typography sx={{ fontSize: 14, color: 'text.secondary', py: 1 }}>
        This pack has no separate atmospheric arrival or landing burns that these options can change.
      </Typography> : <>
        <TextField select fullWidth size="small" label="Celestial body" value={bodyId} onChange={event => setBodyId(event.target.value)} sx={{ ...fieldStyles, mb: 1.5 }}
          slotProps={{ select: {
            renderValue: () => <Box sx={{ display: 'flex', alignItems: 'center', gap: .75, minWidth: 0 }}>
              <Box component="span" sx={{ width: 7, height: 7, flexShrink: 0, borderRadius: '50%', bgcolor: capability?.body.color }} />
              <Box component="span" sx={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{capability?.body.name}</Box>
              <Typography component="span" sx={{ maxWidth: '55%', color: selected?.landingMethod === 'reference' && !selected.capture ? 'text.secondary' : '#92d5c6', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary(selected)}</Typography>
            </Box>,
            MenuProps: { slots: { transition: Fade }, slotProps: { paper: { sx: { maxWidth: 'calc(100vw - 24px)' } } } },
          } }}>
          {capabilities.map(option => <MenuItem key={option.body.id} value={option.body.id} aria-label={option.body.name} aria-description={summary(draft.find(choice => choice.bodyId === option.body.id))} sx={{ minWidth: 0, maxWidth: 'calc(100vw - 32px)', minHeight: 44, gap: 1, fontSize: 14 }}>
            <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, bgcolor: option.body.color }} />
            <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{option.body.name}</Box>
            <Typography component="span" sx={{ color: 'text.secondary', fontSize: 12, maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary(draft.find(choice => choice.bodyId === option.body.id))}</Typography>
          </MenuItem>)}
        </TextField>
        {capability && selected && <Stack spacing={1.5}>
          {capability.landing && <Box component="section" aria-labelledby="atmospheric-landing-heading">
            <Typography id="atmospheric-landing-heading" component="h3" sx={{ mb: .75, fontSize: 16, fontWeight: 700 }}>Landing method</Typography>
            <RadioGroup value={selected.landingMethod} onChange={(_, value) => update({ landingMethod: value as LandingMethod })} aria-label={`Landing method at ${capability.body.name}`} sx={{ gap: .75 }}>
              {methods.map(method => {
                const active = selected.landingMethod === method.value
                const builtInDefault = method.value === 'atmospheric' && defaultBodies.has(bodyId)
                const optionDescription = [
                  method.value === 'reference' && budgets.length > 1
                    ? `Reference steps: ${budgets.map(value => `${format.format(value)} m/s`).join(', ')}` : method.budget,
                  builtInDefault ? 'Built-in default' : null,
                ].filter(Boolean).join('. ')
                return <Box key={method.value} sx={{ minWidth: 0, border: '1px solid', borderColor: active ? '#73c8fa80' : 'divider', borderRadius: 1.25, bgcolor: active ? '#73c8fa0a' : surfaces.inset, '&:focus-within': { outline: '2px solid #73c8fa', outlineOffset: 1 } }}>
                  <FormControlLabel value={method.value}
                    sx={{ m: 0, px: .75, width: '100%', minHeight: 44, '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0, pr: .5 } }}
                    control={<Radio size="small" slotProps={{ input: { 'aria-label': method.label, 'aria-description': optionDescription } }} sx={{ p: .75 }} />}
                    label={<Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 1, py: .75 }}>
                      <Box sx={{ minWidth: 0, flex: '1 1 auto' }}>
                        <Typography component="span" sx={{ fontSize: 14, fontWeight: 500 }}>{method.label}</Typography>
                        {builtInDefault && <Typography component="span" sx={{ display: 'block', fontSize: 12, color: '#92d5c6' }}>Built-in default</Typography>}
                      </Box>
                      <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{method.budget}</Typography>
                    </Box>} />
                  {method.value === 'custom' && active && <Box sx={{ pl: { xs: 1, sm: 4.5 }, pr: 1, pt: .5, pb: 1 }}>
                    <TextField required fullWidth size="small" type="number" label={`Landing Delta-V at ${capability.body.name}`} value={selected.customLandingText}
                      error={selectedInvalid} onChange={event => update({ customLandingText: event.target.value })}
                      helperText={selectedInvalid ? 'Enter 0–1,000,000 m/s. Zero is allowed.' : undefined}
                      sx={fieldStyles} slotProps={{ htmlInput: { 'aria-label': `Landing Delta-V at ${capability.body.name}`, min: 0, max: 1_000_000, step: 'any' }, input: { endAdornment: <InputAdornment position="end"><Typography sx={{ fontSize: 12 }}>m/s</Typography></InputAdornment> } }} />
                  </Box>}
                </Box>
              })}
            </RadioGroup>
          </Box>}
          {capability.capture && <Box sx={{ px: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 1.25, bgcolor: surfaces.inset }}>
            <FormControlLabel labelPlacement="start" sx={{ m: 0, py: .5, gap: .5, width: '100%', minHeight: 48, justifyContent: 'space-between' }}
              control={<Switch checked={selected.capture} onChange={(_, checked) => update({ capture: checked })}
                slotProps={{ input: { role: 'switch', 'aria-label': `Atmospheric capture at ${capability.body.name}`, 'aria-describedby': 'capture-description' } }} />}
              label={<>
                <Typography component="span" sx={{ display: 'block', fontSize: 14, fontWeight: 500 }}>Atmospheric capture</Typography>
                <Typography id="capture-description" component="span" sx={{ display: 'block', fontSize: 12, color: 'text.secondary' }}>Assume a 0 m/s capture burn.</Typography>
              </>} />
          </Box>}
          <Divider />
          <Box component="section" aria-labelledby="atmosphere-limits" sx={{ color: 'text.secondary', '& p': { fontSize: 13, lineHeight: 1.5 } }}>
            <Typography id="atmosphere-limits" component="h3" sx={{ fontSize: 14, fontWeight: 700, color: 'text.primary', mb: .5 }}>Assumptions and limits</Typography>
            {capability.landing && <Typography>Atmospheric braking and parachutes replace the landing engine burn. A powered budget applies to each supported landing step. Reference landing placeholders give neither a verified cost nor a guaranteed maximum.</Typography>}
            <Typography sx={{ mt: capability.landing ? .5 : 0 }}>{capability.capture && 'Atmospheric capture replaces the supported capture burn. '}Safe entry is outside the model. Deorbit and correction burns are separate, and complete transfers keep their original budgets when savings cannot be isolated.</Typography>
          </Box>
        </Stack>}
      </>}
    </DialogContent>
    <DialogActions sx={{ flexShrink: 0, flexWrap: 'wrap', justifyContent: 'space-between', px: 2, py: 1, columnGap: 1, rowGap: .5, borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
      {invalidElsewhere && <Box role="alert" sx={{ display: 'flex', alignItems: 'center', gap: .5, flex: '1 1 100%', minWidth: 0 }}>
        <Typography sx={{ flex: 1, minWidth: 0, fontSize: 12, lineHeight: 1.5, color: 'secondary.main', overflowWrap: 'anywhere' }}>Check landing Delta-V for {invalidBodyName}.</Typography>
        <Button size="small" onClick={() => setBodyId(invalidElsewhere.bodyId)} sx={{ minHeight: 32, fontSize: 11 }}>Review</Button>
      </Box>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'max-content max-content' }, gap: .5, minWidth: 0, flex: { xs: '1 1 100%', sm: '0 1 auto' } }}>
        <Tooltip describeChild title={capabilities.length ? referenceActionDescription : ''}>
          <span><Button size="small" disabled={!capabilities.length} aria-description={referenceActionDescription}
            onClick={() => setDraft(choices => choices.map(choice => ({ ...choice, capture: false, landingMethod: 'reference' })))}
            sx={resetButton}>Use map budgets</Button></span>
        </Tooltip>
        <Tooltip describeChild title={capabilities.length ? defaultsActionDescription : ''}>
          <span><Button size="small" disabled={!capabilities.length} aria-description={defaultsActionDescription}
            onClick={() => setDraft(createAtmosphericChoices(pack, defaults))} sx={resetButton}>Restore defaults</Button></span>
        </Tooltip>
      </Box>
      <Stack direction="row" spacing={.5} sx={{ flex: { xs: '1 1 100%', sm: '0 1 auto' }, justifyContent: 'flex-end' }}>
        <Button size="small" onClick={onClose} sx={footerButton}>Cancel</Button>
        <Tooltip describeChild title={valid ? applyActionDescription : ''}>
          <span><Button size="small" variant="contained" disabled={!valid} aria-description={applyActionDescription}
            onClick={() => { if (valid) onApply(toAtmosphericPlan(pack, draft, isBuiltIn)) }} sx={footerButton}>Apply</Button></span>
        </Tooltip>
      </Stack>
    </DialogActions>
  </>
}

export default function AtmosphereDialog({ open, pack, plan, isBuiltIn, initialBodyId, onApply, onClose }: AtmosphereDialogProps) {
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="atmosphere-heading" sx={{ '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' } }}>
    <AtmosphereContent key={`${pack.id}:${open}:${initialBodyId ?? ''}`} pack={pack} plan={plan} isBuiltIn={isBuiltIn} initialBodyId={initialBodyId} onApply={onApply} onClose={onClose} />
  </Dialog>
}
