import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { EditableField } from '../../components/ui/Input'
import { ConfirmModal } from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import { useToast } from '../../components/ui/Toast'
import { get, patch, post } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'

const SIGN_IN = 'Sign-in pages only (login, registration, password pages).'
// title, tag, note, rows [key, label, options | 'color', hint]
const CARDS = [
  ['CRM Interface', null, 'Which design every employee sees.', [['br_ui_folder', 'Employees See', ['Classic', 'New design']]]],
  ['Client Portal', null, 'The new-design portal uses the Color Palette; the classic portal uses the "Classic Design Only" colours.', [['br_portal_version', 'Clients See', ['Classic', 'New design']], ['br_portal_bg', 'Sign-in Background', ['Modern', 'Classic (market tickers)']]]],
  ['Portal Appearance', ['Classic & New Design', '#4fc55b'], 'Apply to the portal in both designs.', [['br_brand_default_theme', 'Default appearance', ['Dark', 'Light'], 'Every portal page. Clients can still switch light / dark.'], ['br_brand_cta_style', 'CTA style', ['Button', 'Text link'], SIGN_IN], ['br_brand_show_ticker_bg', 'Background style', ['Ticker (animated)', 'Solid colour', 'Custom image'], SIGN_IN], ['br_brand_ticker_charts', 'Ticker chart overlay', ['Without charts', 'With charts'], SIGN_IN], ['br_brand_logo_dark_white', 'Logo in dark mode', ['Original colours', 'Turned white'], 'New design only, every portal page in dark mode.']]],
  ['Portal Colours', ['Classic Design Only', '#e2ab3b'], 'Used only while the portal is on the classic design. Leave them unchanged to keep the original look.', [['br_brand_cta_color', 'CTA gradient start', 'color'], ['br_brand_cta_color_2', 'CTA gradient end', 'color'], ['br_brand_primary_color', 'Primary (inputs / links)', 'color'], ['br_brand_card_bg_color', 'Card background colour', 'color', 'Dark mode.'], ['br_brand_dark_text_color', 'Text colour', 'color', 'Dark mode.']]],
]
const PALETTE = [['br_tone', 'Surface Style', ['Colorful', 'Neutral', 'Sahmee']], ['br_mode', 'Default Theme (CRM)', ['Light', 'Dark']], ['br_color_primary', 'Main Color', 'color'], ['br_color_secondary', 'Second Color', 'color'], ['br_color_accent', 'Accent Color', 'color'], ['br_color_buy', 'Buy / Profit', 'color'], ['br_color_sell', 'Sell / Loss', 'color']]

// name, tone, main, second, accent, buy, sell
const PRESETS = [
  ['Indigo', 'Colorful', '#7c6cff', '#4f8bff', '#22d3ee', '#14c38e', '#ff5470'], ['Ocean', 'Colorful', '#2b8cff', '#00a3ff', '#7ce7ff', '#19c37d', '#ff5a5f'],
  ['Emerald', 'Colorful', '#10b981', '#14b8a6', '#a3e635', '#22c55e', '#ef4444'], ['Sunset', 'Colorful', '#ff7a59', '#f43f8e', '#ffb020', '#14c38e', '#e5304f'],
  ['Royal', 'Colorful', '#8b5cf6', '#d946ef', '#22d3ee', '#14c38e', '#ff5470'], ['Graphite', 'Colorful', '#64748b', '#94a3b8', '#38bdf8', '#34d399', '#fb7185'],
  ['Muted', 'Neutral', '#3e63dd', '#5b7bd5', '#8da2d8', '#1f9d6b', '#e5484d'], ['Sahmee', 'Sahmee', '#4ea6ea', '#1e9be0', '#8cc8f5', '#17b090', '#d6323c'],
]
const PRESET_KEYS = ['br_tone', 'br_color_primary', 'br_color_secondary', 'br_color_accent', 'br_color_buy', 'br_color_sell']

export default function BrandingPage() {
  const { can } = useAuth()
  const { run } = useToast()
  const [s, setS] = useState(null)
  const [reset, setReset] = useState(false)
  const [preset, setPreset] = useState(null)
  useEffect(() => { get('settings/').then(setS) }, [])
  if (!s) return <Spinner />
  const write = can('Config', 2)
  const savePreset = async () => {
    const values = Object.fromEntries(PRESET_KEYS.map((key, i) => [key, preset[i + 1]]))
    const r = await run(patch('settings/', values), 'Saved')
    if (r) { setS(r); setPreset(null) }
  }
  const row = ([key, label, options, hint]) => <EditableField key={key} label={label} hint={hint} value={s[key]} type={options === 'color' ? 'color' : 'select'} options={options === 'color' ? undefined : asOptions(options)} readOnly={!write} onSave={async (v) => { const r = await run(patch('settings/', { [key]: v }), 'Saved'); if (r) setS(r); return r }} />
  const badge = (tag) => tag && <span className="badge" style={{ background: tag[1] }}>{tag[0]}</span>
  return (
    <>
      <h2 className="page-title" style={{ textTransform: 'none' }}>Branding</h2>
      <div className="cards-2">{CARDS.map(([title, tag, note, rows]) => <div className="card" key={title}><h4>{title} {badge(tag)}</h4><p>{note}</p>{rows.map(row)}</div>)}</div>
      <div className="card"><div className="card-head"><h4>Color Palette &amp; Default Theme {badge(['New Design · CRM + Portal', '#458bc4'])}</h4>{write && <Button kind="amber" onClick={() => setReset(true)}>Back to default colors</Button>}</div><p>Used by every new-design page of the CRM and of the portal (the classic designs ignore it).</p>{write && <div className="my-2 flex flex-wrap gap-2">
        {PRESETS.map((p) => <button type="button" key={p[0]} aria-pressed={preset === p} onClick={() => setPreset(p)} className={`rounded border p-2 text-center text-xs ${preset === p ? 'ring-2 ring-sky-500' : ''}`}>
          <span className="mb-1 block h-5 w-20 rounded" style={{ background: `linear-gradient(135deg, ${p[2]}, ${p[3]}, ${p[4]})` }} />
          <span className="mb-1 flex justify-center gap-1">{[p[5], p[6]].map((c) => <i key={c} className="h-2 w-6 rounded" style={{ background: c }} />)}</span>
          <b className="block">{p[0]}</b>{p[1]}
        </button>)}
      </div>}<div className="cards-2">{PALETTE.map(row)}</div>{write && <div className="mt-3 text-right"><Button disabled={!preset} onClick={savePreset}>Save</Button></div>}</div>
      {reset && <ConfirmModal text="Set the five palette colors back to their defaults?" onClose={() => setReset(false)} onConfirm={() => post('settings/reset-colors/').then(setS)} />}
    </>
  )
}
